/**
 * Builds public/data/stories/<id>.json: for each step of a story
 * (src/stories/), the land that the polities it follows gained since the step
 * before, which the map lights up. It is worked out from the historical
 * borders the app ships (public/data/borders), so run it again after they
 * change, or after a story's moments do (src/stories/stories.test.ts checks).
 *
 * Also us-states.json and japan.json, the outlines of the US states and of
 * Japan's prefectures, from Natural Earth's states and provinces (public
 * domain).
 *
 *   node scripts/build-stories-data.ts   # about a minute
 */
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Feature, MultiPolygon, Polygon, Position } from 'geojson'
import { createServer } from 'vite'
import { bbox, polygonParts } from '../src/lib/polygons.ts'
import type { Bounds, Story } from '../src/stories/types.ts'
import { fetchWithRetry } from './lib/fetchRetry.ts'
import { mapshaper } from './lib/mapshaper.ts'
import { ringWidth } from './lib/mosaic.ts'

const ROOT = join(import.meta.dirname, '..')
const OUT = join(ROOT, 'public', 'data', 'stories')
/** Natural Earth's states and provinces; only the 1:10m ones cover Japan. */
const PROVINCES = (scale: '10m' | '50m') =>
  `https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_${scale}_admin_1_states_provinces.geojson`
/** They took no part in the wars the map marks: one was the land of the Ainu, the other a kingdom. */
const NOT_JAPAN = ['Hokkaidō', 'Okinawa']
/** Strips narrower than this, km, are one border traced twice, not land that changed hands. */
const LEAST_WIDTH_KM = 12

/** What this script uses of src/data/borders.ts. */
interface Borders {
  periodFor: (year: number) => number | null
  borderFile: (period: number) => string
  readBorderFile: (topology: unknown) => (period: number) => {
    areas: { features: Feature<Polygon | MultiPolygon, { NAME: string }>[] }
  }
}

const readJson = async <T>(file: string) => JSON.parse(await readFile(file, 'utf8')) as T
const feature = (coordinates: Position[][][]): Feature<MultiPolygon> => ({
  type: 'Feature',
  properties: {},
  geometry: { type: 'MultiPolygon', coordinates },
})

/** Elsewhere than where a step looks, a change is the atlas redrawn, not part of the story. */
function middleIn(ring: Position[], [west, south, east, north]: Bounds): boolean {
  const [w, s, e, n] = bbox(ring)
  const [lon, lat] = [(w + e) / 2, (s + n) / 2]
  return lon > west && lon < east && lat > south && lat < north
}

async function regions(
  scale: '10m' | '50m',
  country: string,
  count: number,
  without: string[] = [],
) {
  const source = (await (await fetchWithRetry(PROVINCES(scale))).json()) as {
    features: Feature<Polygon | MultiPolygon, { iso_a2: string; name: string }>[]
  }
  const round = (ring: Position[]) =>
    ring.map(([lon, lat]) => [Number(lon.toFixed(3)), Number(lat.toFixed(3))])
  const features = source.features
    .filter((f) => f.properties.iso_a2 === country && !without.includes(f.properties.name))
    .map((f) => ({
      ...feature(polygonParts(f.geometry).map((part) => part.map(round))),
      properties: { name: f.properties.name },
    }))
  if (features.length !== count)
    throw new Error(`${country}: ${features.length} regions, not ${count}`)
  return { type: 'FeatureCollection', features }
}

async function gains(story: Story, follows: readonly string[], borders: Borders, work: string) {
  const held = await Promise.all(
    story.steps.map(async ({ when }) => {
      const period = borders.periodFor(when)
      if (period === null) throw new Error(`${story.id}: no borders for ${when}`)
      const file = join(ROOT, 'public', 'data', 'borders', `${borders.borderFile(period)}.json`)
      const { areas } = borders.readBorderFile(await readJson(file))(period)
      return areas.features
        .filter((f) => follows.includes(f.properties.NAME))
        .flatMap((f) => polygonParts(f.geometry))
    }),
  )
  // (A story may begin before its empire and end after it.)
  if (!held.some((parts) => parts.length)) throw new Error(`${story.id}: nothing to follow`)
  return Promise.all(
    held.map(async (now, i): Promise<Feature<MultiPolygon> | null> => {
      const { bounds, wins = true } = story.steps[i]
      if (i === 0 || !wins || !now.length) return null
      const at = (name: string) => join(work, `${story.id}-${i}-${name}.json`)
      await writeFile(at('now'), JSON.stringify(feature(now)))
      await writeFile(at('before'), JSON.stringify(feature(held[i - 1])))
      // Piece by piece: erasing from a shape most of whose pieces are erased exactly leaves nothing.
      await mapshaper(
        '-i', at('now'), '-clean', '-dissolve', '-explode',
        ...(held[i - 1].length ? ['-erase', at('before')] : []),
        '-o', at('out'), 'format=geojson', 'precision=0.01',
      ) // prettier-ignore
      // mapshaper writes shapes without attributes as a collection of geometries.
      const out = await readJson<MultiPolygon | Polygon | { geometries: MultiPolygon[] }>(at('out'))
      const geometries = 'geometries' in out ? out.geometries : [out]
      const parts = geometries
        .flatMap((g) => polygonParts(g))
        .filter(([outer]) => ringWidth(outer) >= LEAST_WIDTH_KM && middleIn(outer, bounds))
      return parts.length ? feature(parts) : null
    }),
  )
}

// The app's modules import each other as Vite resolves them, so Vite loads them here too.
const vite = await createServer({
  root: ROOT,
  logLevel: 'error',
  server: { middlewareMode: true, ws: false },
  appType: 'custom',
})
const work = await mkdtemp(join(tmpdir(), 'philoterra-stories-'))
try {
  const borders = (await vite.ssrLoadModule('/src/data/borders.ts')) as unknown as Borders
  const { STORIES } = (await vite.ssrLoadModule('/src/stories/stories.ts')) as unknown as {
    STORIES: readonly Story[]
  }
  await mkdir(OUT, { recursive: true })
  const [states, japan] = await Promise.all([
    regions('50m', 'US', 51),
    regions('10m', 'JP', 45, NOT_JAPAN),
  ])
  await writeFile(join(OUT, 'us-states.json'), JSON.stringify(states))
  await writeFile(join(OUT, 'japan.json'), JSON.stringify(japan))
  for (const story of STORIES) {
    if (!story.follows) continue
    const gained = await gains(story, story.follows, borders, work)
    await writeFile(join(OUT, `${story.id}.json`), JSON.stringify({ gained }))
    console.log(`${story.id}: land gained in ${gained.filter(Boolean).length} steps`)
  }
} finally {
  await vite.close()
  await rm(work, { recursive: true, force: true })
}
