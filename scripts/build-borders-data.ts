/**
 * Builds the self-hosted historical borders, public/data/borders/, from
 * Cliopatria, the Seshat Global History Databank's map of the world's states
 * from 3400 BCE to today (Bennett et al. 2025, Scientific Data,
 * doi:10.1038/s41597-025-04516-9; CC BY 4.0). Its polygons were traced from
 * historical atlases and regional sources onto one base map, about 7 km to a
 * pixel, and reviewed by Seshat's historians; each holds for a span of years,
 * and the map changes at the ~500 years its sources depict. Known mistakes
 * are put right first (scripts/lib/borderCorrections.ts): mostly changes it
 * shows years late, which get their true dates.
 *
 * Every span of time in which no border changes (a period) is cleaned into
 * a mosaic:
 *  1. corrections go over Cliopatria's own records, and what is left of those
 *     in a narrow rim around a correction joins it;
 *     mapshaper gives each other overlap to the smaller polity and merges
 *     each polity's pieces (Cliopatria's states are drawn separately, so
 *     neighbours overlap a little), and hair-thin slivers are cut off
 *     (scripts/lib/mosaic.ts);
 *  2. land that no polity holds is found from Natural Earth's coastlines
 *     (public domain). Strips of it narrower than FRINGE_KM along a polity's
 *     coast are tracing error (the source maps aren't aligned with any
 *     coastline data), so they go to the polity they touch; the rest is
 *     unclaimed land;
 *  3. the borders between polities, and between a polity and unclaimed land,
 *     are kept as lines, each once; coasts are left to the base map's water;
 *  4. each polity gets its label point and a tint no neighbour shares,
 *     keeping its tint from the period before where it can.
 * Consecutive periods go into one TopoJSON file (sized by MAX_VERTICES),
 * which stores each border once however many periods use it, and
 * src/data/borderPeriods.ts lists the periods and files for the app.
 *
 *   node scripts/build-borders-data.ts   # about 2½ hours on 8 cores
 *   node scripts/build-borders-data.ts --files bc530,bc331
 *
 * With --files, only the periods from the first of these files to the last are
 * built again, after a correction that concerns no others: every other file
 * stays as it is, byte for byte (a full build moves the files' limits and the
 * tints of everything after a new period). It fails if the correction changes
 * a period outside them.
 *
 * mapshaper runs through npx at a pinned version, so the app doesn't depend on it.
 */
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { availableParallelism, tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Feature, MultiLineString, MultiPolygon, Polygon, Position } from 'geojson'
import { BORDER_FILES, BORDER_PERIODS } from '../src/data/borderPeriods.ts'
import { borderFileName } from '../src/data/bordersShared.ts'
import { inRing, partArea, polygonParts } from '../src/lib/polygons.ts'
import { CORRECTIONS } from './lib/borderCorrections.ts'
import { readCliopatria, type Group, type Row } from './lib/cliopatria.ts'
import { correct, startOf } from './lib/corrections.ts'
import { fetchWithRetry } from './lib/fetchRetry.ts'
import { mapshaper } from './lib/mapshaper.ts'
import { annotate, cutAtNecks, dropSlivers, ringWidth, type Polities } from './lib/mosaic.ts'
import { zipEntries } from './lib/zip.ts'

const CLIOPATRIA_VERSION = 'v0.2.2'
const CLIOPATRIA = `https://raw.githubusercontent.com/Seshat-Global-History-Databank/cliopatria/${CLIOPATRIA_VERSION}/cliopatria.geojson.zip`
// Natural Earth's 1:50m land, only to tell unclaimed land from the sea.
const LAND =
  'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_50m_land.geojson'
const ROOT = join(import.meta.dirname, '..')
const OUT = join(ROOT, 'public', 'data', 'borders')
const PERIODS_MODULE = join(ROOT, 'src', 'data', 'borderPeriods.ts')
/**
 * TopoJSON grid: a hundred-thousandth of a file's extent, about 400 m
 * across the world, well under Cliopatria's ~7 km pixels.
 */
const QUANTIZATION = '100000'
/** South Sudan's independence, the last change the base map's borders show: the time line stops here. */
const END = startOf('2011-07-09')
/**
 * Unclaimed strips along a coast narrower than this, km, are the coast's
 * tracing error: about Cliopatria's pixel and a half (0.07°, ~7 km).
 */
const FRINGE_KM = 10
/** Rims narrower than this, km, that a correction leaves of the record it covers are two tracings' difference. */
const RIM_KM = 15
/** A file holds consecutive periods until their polygons add up to about this many points. */
const MAX_VERTICES = 60_000

/** What the app gets for each polity (src/data/borders.ts, BorderProps). */
interface PolityInfo {
  NAME: string
  WIKI: string | null
  /** Empires, kingdoms or confederations it was part of. */
  PARTOF?: { name: string; wiki: string | null }[]
  /** Alliances and nominal overlords. */
  TIES?: string[]
  /** The time these borders hold for (decimal astronomical years; `until` exclusive). */
  SPAN: [number, number]
  COLOR: number
  LABEL_X: number
  LABEL_Y: number
  AREA: number
}

interface PeriodResult {
  start: number
  end: number
  polities: Feature<Polygon | MultiPolygon, PolityInfo>[]
  lines: Position[][]
}

const readJson = async <T>(file: string) => JSON.parse(await readFile(file, 'utf8')) as T
const collection = (features: unknown[]) => ({ type: 'FeatureCollection', features })

/** A group's name without Cliopatria's brackets. */
const groupName = (name: string) => name.replace(/^\((.*)\)$/, '$1')

/**
 * What a polity was part of in a period (its groups, and the groups those
 * belonged to), and its alliances and nominal overlords then.
 */
function memberships(row: Row, groups: Group[]): Pick<PolityInfo, 'PARTOF' | 'TIES'> {
  const byName = new Map(groups.map((g) => [g.name, g]))
  const partOf: NonNullable<PolityInfo['PARTOF']> = []
  const queue = [...row.groups]
  const seen = new Set(queue)
  while (queue.length) {
    const group = byName.get(queue.shift()!)
    // A group whose own years don't cover the period says nothing about it.
    if (!group || group.type !== 'POLITY') continue
    const name = groupName(group.name)
    if (name !== row.name) partOf.push({ name, wiki: group.wiki })
    for (const g of group.groups) {
      if (seen.has(g)) continue
      seen.add(g)
      queue.push(g)
    }
  }
  const ties = groups
    .filter((g) => g.type === 'RELATION' && g.members.includes(row.name))
    .map((g) => groupName(g.name))
  return {
    ...(partOf.length ? { PARTOF: partOf } : {}),
    ...(ties.length ? { TIES: [...new Set(ties)] } : {}),
  }
}

const features = (rows: Row[]) =>
  collection(
    rows.map((r) => ({ type: 'Feature', properties: { NAME: r.name }, geometry: r.geometry })),
  )

/** Corrections kept only where their `only` shape is. */
async function clipped(work: string, rows: Row[]): Promise<Row[]> {
  return pool(rows, availableParallelism(), async (row, i) => {
    if (!row.only) return row
    const at = (name: string) => join(work, `clip${i}-${name}.json`)
    await writeFile(at('shape'), JSON.stringify(features([row])))
    await writeFile(at('only'), JSON.stringify(features([{ ...row, geometry: row.only }])))
    await mapshaper(
      '-i', at('shape'), '-clean', '-dissolve', 'NAME', '-clip', at('only'), '-o', at('out'),
      'format=geojson',
    ) // prettier-ignore
    // mapshaper writes an empty clip as a GeometryCollection, not a FeatureCollection.
    const geometry = (await readJson<Partial<Polities>>(at('out'))).features?.[0]?.geometry
    if (!geometry) throw new Error(`${row.name} (${row.from} to ${row.until}): no land there`)
    return { ...row, geometry, only: undefined }
  })
}

/** Which polity each outline point belongs to. */
function pointOwners(polities: Polities): Map<string, number> {
  const owner = new Map<string, number>()
  polities.features.forEach((f, i) => {
    for (const rings of polygonParts(f.geometry))
      for (const ring of rings) for (const p of ring) owner.set(`${p[0]},${p[1]}`, i)
  })
  return owner
}

/** The polity a piece of land touches most (sharing at least two points), if any. */
function touched(piece: Position[], owner: Map<string, number>): number | null {
  const touching = new Map<number, number>()
  for (const p of piece) {
    const i = owner.get(`${p[0]},${p[1]}`)
    if (i !== undefined) touching.set(i, (touching.get(i) ?? 0) + 1)
  }
  const best = [...touching].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]
  return best && best[1] >= 2 ? best[0] : null
}

/**
 * The corrections of a period over Cliopatria's own records. Their outlines
 * never quite match, so the narrow rims left of the records under them
 * (RIM_KM) go to the correction.
 */
async function overlaid(dir: string, active: Row[]): Promise<Polities> {
  const at = (name: string) => join(dir, name)
  const base = active.filter((r) => !r.over)
  const over = active.filter((r) => r.over)
  if (!over.length) return features(active) as Polities
  await writeFile(at('base.json'), JSON.stringify(features(base)))
  await writeFile(at('over.json'), JSON.stringify(features(over)))
  await mapshaper(
    '-i', at('over.json'), '-clean', 'overlap-rule=min-area', '-dissolve', 'NAME',
    '-o', at('overlay.json'), 'format=geojson',
  ) // prettier-ignore
  await mapshaper(
    '-i', at('base.json'), '-clean', 'overlap-rule=min-area', '-dissolve', 'NAME',
    '-o', at('under.json'), 'format=geojson',
    '-erase', at('overlay.json'), '-o', at('rest.json'), 'format=geojson',
  ) // prettier-ignore
  const overlay = await readJson<Polities>(at('overlay.json'))
  const under = await readJson<Polities>(at('under.json'))
  const rest = await readJson<Polities>(at('rest.json'))
  // Pieces as they were before the corrections, by their size: only cut ones have rims.
  const sizes = (p: Polities) =>
    new Set(
      p.features.flatMap((f) =>
        f.geometry
          ? polygonParts(f.geometry).map((r) => `${f.properties.NAME} ${partArea(r).toFixed(5)}`)
          : [],
      ),
    )
  const whole = sizes(under)
  const owner = pointOwners(overlay)
  const rims = overlay.features.map((): Position[][][] => [])
  const left = rest.features.flatMap((f) => {
    if (!f.geometry) return []
    const kept: Position[][][] = []
    for (const part of polygonParts(f.geometry)) {
      if (whole.has(`${f.properties.NAME} ${partArea(part).toFixed(5)}`)) {
        kept.push(part)
        continue
      }
      const [outer, ...holes] = part
      for (const piece of cutAtNecks(outer, RIM_KM)) {
        const to = ringWidth(piece) < RIM_KM ? touched(piece, owner) : null
        if (to === null)
          kept.push([piece, ...holes.filter(([[lon, lat]]) => inRing(lon, lat, piece))])
        else rims[to].push([piece])
      }
    }
    return kept.length ? [{ ...f, geometry: { type: 'MultiPolygon', coordinates: kept } }] : []
  })
  return collection([
    ...left,
    ...overlay.features.map((f, i) => ({
      ...f,
      geometry: { type: 'MultiPolygon', coordinates: [...polygonParts(f.geometry), ...rims[i]] },
    })),
  ]) as Polities
}

/** One period's mosaic: polities, and the borders to draw. */
async function buildPeriod(
  dir: string,
  active: Row[],
): Promise<{ polities: Polities; lines: Position[][] }> {
  const at = (name: string) => join(dir, name)
  // 1. Corrections on top, other overlaps to the smaller polity, one feature per polity, slivers out.
  await writeFile(at('active.json'), JSON.stringify(await overlaid(dir, active)))
  await mapshaper(
    '-i', at('active.json'),
    '-clean', 'overlap-rule=min-area',
    '-dissolve', 'NAME',
    '-o', at('merged.json'), 'format=geojson',
  ) // prettier-ignore
  const polities = dropSlivers(await readJson<Polities>(at('merged.json'))).polities
  await writeFile(at('polities.json'), JSON.stringify(polities))

  // 2. Land no polity holds; strips of it along a polity's coast go to that polity.
  await mapshaper(
    '-i', join(dir, '..', 'land.json'),
    '-erase', at('polities.json'),
    '-o', at('unclaimed.json'), 'format=geojson',
  ) // prettier-ignore
  const unclaimed = await readJson<Polities>(at('unclaimed.json'))
  const owner = pointOwners(polities)
  const extra = polities.features.map((): Position[][][] => [])
  const kept: Position[][][] = []
  for (const f of unclaimed.features) {
    if (!f.geometry) continue
    for (const [outer, ...holes] of polygonParts(f.geometry)) {
      for (const piece of cutAtNecks(outer, FRINGE_KM)) {
        if (ringWidth(piece) >= FRINGE_KM) {
          // Holes (polities within the unclaimed land) go with the piece around them.
          kept.push([piece, ...holes.filter(([[lon, lat]]) => inRing(lon, lat, piece))])
          continue
        }
        // A strip touching no polity is just a sliver of unclaimed land: no border to draw.
        const to = touched(piece, owner)
        if (to !== null) extra[to].push([piece])
      }
    }
  }
  const mosaic = collection([
    ...polities.features.map((f, i) => ({
      ...f,
      geometry: { type: 'MultiPolygon', coordinates: [...polygonParts(f.geometry), ...extra[i]] },
    })),
    {
      type: 'Feature',
      properties: { NAME: null },
      geometry: { type: 'MultiPolygon', coordinates: kept },
    },
  ])
  await writeFile(at('mosaic.json'), JSON.stringify(mosaic))

  // 3. Each polity in one piece again, and the borders between different neighbours.
  // (mapshaper writes one file per layer into an existing folder.)
  await mkdir(at('out'))
  await mapshaper(
    '-i', at('mosaic.json'), 'name=polities',
    '-clean', 'overlap-rule=min-area', 'close-outer-gaps',
    '-dissolve', 'NAME',
    '-innerlines', 'where=A.NAME !== B.NAME', '+', 'name=lines',
    '-o', at('out'), 'format=geojson', 'target=*',
  ) // prettier-ignore
  const cleaned = await readJson<Polities>(at('out/polities.json'))
  // A lone polity has no borders, and mapshaper writes no file for them.
  const borders = existsSync(at('out/lines.json'))
    ? await readJson<{
        geometries: (MultiLineString | { type: 'LineString'; coordinates: Position[] })[]
      }>(at('out/lines.json'))
    : { geometries: [] }
  return {
    polities: {
      ...cleaned,
      features: cleaned.features.filter((f) => f.properties.NAME && f.geometry),
    },
    lines: borders.geometries.flatMap((g) =>
      g.type === 'LineString' ? [g.coordinates] : g.coordinates,
    ),
  }
}

/** Runs `task` over `items`, `limit` at a time, keeping their order. */
async function pool<T, R>(items: T[], limit: number, task: (item: T, i: number) => Promise<R>) {
  const results: R[] = new Array(items.length)
  let next = 0
  await Promise.all(
    Array.from({ length: limit }, async () => {
      while (next < items.length) {
        const i = next++
        results[i] = await task(items[i], i)
      }
    }),
  )
  return results
}

const vertexCount = (coords: unknown): number =>
  Array.isArray(coords) && typeof coords[0] === 'number'
    ? 1
    : (coords as unknown[]).reduce<number>((s, c) => s + vertexCount(c), 0)

/** The part of the time line to build: all of it, or the files named after --files. */
function partToBuild(): { from: number; until: number } | null {
  const at = process.argv.indexOf('--files')
  if (at < 0) return null
  const named = (process.argv[at + 1] ?? '').split(',').map((name) => {
    const i = BORDER_FILES.findIndex((start) => borderFileName(start) === name)
    if (i < 0) throw new Error(`No borders file called "${name}"`)
    return i
  })
  return {
    from: BORDER_FILES[Math.min(...named)],
    until: BORDER_FILES[Math.max(...named) + 1] ?? END,
  }
}

/** The tints polities have in the shipped file at `side` of a year: just before it, or from it on. */
async function shippedTints(year: number, side: 'before' | 'from'): Promise<Map<string, number>> {
  const file = BORDER_FILES.findLast((start) => (side === 'from' ? start <= year : start < year))
  if (file === undefined) return new Map()
  const topology = await readJson<{
    objects: {
      polities: { geometries: { properties: PolityInfo & { FROM: number; UNTIL: number } }[] }
    }
  }>(join(OUT, `${borderFileName(file)}.json`))
  return new Map(
    topology.objects.polities.geometries
      .map((g) => g.properties)
      .filter((p) => (side === 'from' ? p.FROM === year : p.UNTIL === year))
      .map((p) => [p.NAME, p.COLOR]),
  )
}

async function main() {
  const part = partToBuild()
  const work = await mkdtemp(join(tmpdir(), 'philoterra-borders-'))
  try {
    console.log(`Fetching Cliopatria ${CLIOPATRIA_VERSION} and Natural Earth's land…`)
    const zip = Buffer.from(await (await fetchWithRetry(CLIOPATRIA)).arrayBuffer())
    // Cliopatria ships one GeoJSON file.
    const geojson = zipEntries(zip).find((e) => e.name.endsWith('.geojson'))
    if (!geojson) throw new Error('No GeoJSON file in the Cliopatria archive')
    const source = readCliopatria(geojson.read().toString('utf8'))
    const { rows: corrected, groups } = correct(source, CORRECTIONS)
    const rows = await clipped(
      work,
      part ? corrected.filter((r) => r.from < part.until && part.from < r.until) : corrected,
    )
    await writeFile(join(work, 'land.json'), await (await fetchWithRetry(LAND)).text())

    const boundaries = [...new Set(corrected.flatMap((r) => [r.from, r.until]))]
      .filter((y) => y < END)
      .sort((a, b) => a - b)
    const allStarts = boundaries.filter((y) => corrected.some((r) => r.from <= y && y < r.until))
    const inPart = (y: number) => !part || (part.from <= y && y < part.until)
    const starts = allStarts.filter(inPart)
    const others = allStarts.filter((y) => !inPart(y))
    const shipped = part ? BORDER_PERIODS.filter((y) => !inPart(y)) : []
    if (`${others}` !== `${shipped}`)
      throw new Error('The corrections change periods outside the files named: build them too')
    // The app takes each period to run until the next one starts.
    const gap = boundaries.find((y) => y > allStarts[0] && !allStarts.includes(y))
    if (gap !== undefined)
      throw new Error(`No polity is mapped from ${gap}: the time line has a gap`)
    console.log(`${rows.length} polity records, ${starts.length} periods to ${END}`)

    const active = starts.map((start) => rows.filter((r) => r.from <= start && start < r.until))
    let done = 0
    await pool(starts, availableParallelism(), async (_, i) => {
      const dir = join(work, `p${i}`)
      await mkdir(dir)
      const result = await buildPeriod(dir, active[i])
      await rm(dir, { recursive: true, force: true })
      // Kept on disk until its file is written: a thousand periods don't fit in memory at once.
      await writeFile(join(work, `period${i}.json`), JSON.stringify(result))
      if (++done % 50 === 0) console.log(`  ${done} of ${starts.length} periods`)
    })

    // In order: tints carried over, Cliopatria's details attached, then files of
    // consecutive periods up to MAX_VERTICES each (a shape repeated within a file counts once).
    let tints = part ? await shippedTints(part.from, 'before') : new Map<string, number>()
    if (part) {
      for (const start of BORDER_FILES.filter(inPart))
        await rm(join(OUT, `${borderFileName(start)}.json`), { force: true })
    } else {
      await rm(OUT, { recursive: true, force: true })
      await mkdir(OUT, { recursive: true })
    }
    const files: number[] = []
    let chunk: PeriodResult[] = []
    let vertices = 0
    let seen = new Set<string>()
    /** The vertices a period adds to the file being filled, and the shapes it brings. */
    const cost = (period: PeriodResult) => {
      let added = vertexCount(period.lines)
      const shapes = new Set<string>()
      for (const f of period.polities) {
        const key = JSON.stringify(f.geometry.coordinates)
        if (!seen.has(key) && !shapes.has(key)) added += vertexCount(f.geometry.coordinates)
        shapes.add(key)
      }
      return { added, shapes }
    }
    for (let i = 0; i < starts.length; i++) {
      const { polities, lines } = await readJson<Awaited<ReturnType<typeof buildPeriod>>>(
        join(work, `period${i}.json`),
      )
      const start = starts[i]
      const end = boundaries.find((y) => y > start) ?? END
      annotate(polities, tints)
      tints = new Map(polities.features.map((f) => [f.properties.NAME!, f.properties.COLOR!]))
      // A polity's own record, then any correction of the same name.
      const byName = Map.groupBy(active[i], (r) => r.name)
      const groupsThen = groups.filter((g) => g.from <= start && start < g.until)
      const described = polities.features.map((f) => {
        const p = f.properties
        const own = byName.get(p.NAME!)
        if (!own) throw new Error(`${p.NAME} in ${start}: no record`)
        const row = own.find((r) => !r.over) ?? own[0]
        const info: PolityInfo = {
          NAME: row.name,
          WIKI: row.wiki,
          ...memberships(row, groupsThen),
          SPAN: [Math.max(...own.map((r) => r.from)), Math.min(...own.map((r) => r.until))],
          COLOR: p.COLOR!,
          LABEL_X: p.LABEL_X!,
          LABEL_Y: p.LABEL_Y!,
          AREA: p.AREA!,
        }
        return { type: 'Feature' as const, geometry: f.geometry, properties: info }
      })
      const period: PeriodResult = { start, end, polities: described, lines }
      let { added, shapes } = cost(period)
      if (chunk.length > 0 && vertices + added > MAX_VERTICES) {
        files.push(chunk[0].start)
        await writeChunk(work, chunk)
        chunk = []
        vertices = 0
        seen = new Set()
        ;({ added, shapes } = cost(period))
      }
      chunk.push(period)
      vertices += added
      for (const key of shapes) seen.add(key)
    }
    files.push(chunk[0].start)
    await writeChunk(work, chunk)

    if (part && part.until < END) {
      for (const [name, tint] of await shippedTints(part.until, 'from')) {
        const was = tints.get(name)
        if (was !== undefined && was !== tint) console.log(`${name} changes tint in ${part.until}`)
      }
    }

    const allFiles = [...files, ...BORDER_FILES.filter((y) => part && !inPart(y))]
    await writeFile(
      PERIODS_MODULE,
      periodsModule(
        allStarts,
        allFiles.sort((a, b) => a - b),
      ),
    )
    await writeFile(join(OUT, 'SOURCES.txt'), SOURCES)
    console.log(`${starts.length} periods in ${files.length} files`)
  } finally {
    await rm(work, { recursive: true, force: true })
  }
}

/**
 * One file: each polity once for the run of periods its shape and details
 * hold unchanged (FROM to just before UNTIL), and the borders to draw in each
 * period. TopoJSON stores each border once, however many periods share it.
 */
async function writeChunk(work: string, periods: PeriodResult[]) {
  interface Run {
    key: string
    from: number
    until: number
    feature: Feature<Polygon | MultiPolygon, PolityInfo>
  }
  const runs: Run[] = []
  const open = new Map<string, Run>()
  const lines: { from: number; until: number; key: string; coordinates: Position[][] }[] = []
  for (const period of periods) {
    const next = new Map<string, Run>()
    for (const feature of period.polities) {
      const key = JSON.stringify(feature)
      const run = open.get(key)
      if (run) {
        run.until = period.end
        next.set(key, run)
      } else {
        const fresh = { key, from: period.start, until: period.end, feature }
        runs.push(fresh)
        next.set(key, fresh)
      }
    }
    open.clear()
    for (const [k, v] of next) open.set(k, v)
    const key = JSON.stringify(period.lines)
    const previous = lines.at(-1)
    if (previous?.key === key) previous.until = period.end
    else lines.push({ from: period.start, until: period.end, key, coordinates: period.lines })
  }

  // mapshaper sees only an id; the details go back in afterwards.
  const name = borderFileName(periods[0].start)
  const input = join(work, `${name}.json`)
  await writeFile(
    input,
    JSON.stringify(
      collection([
        ...runs.map((r, id) => ({
          type: 'Feature',
          properties: { ID: id },
          geometry: r.feature.geometry,
        })),
        ...lines.flatMap((l, id) =>
          l.coordinates.length
            ? [
                {
                  type: 'Feature',
                  properties: { ID: id },
                  geometry: { type: 'MultiLineString', coordinates: l.coordinates },
                },
              ]
            : [],
        ),
      ]),
    ),
  )
  const topo = join(work, `${name}.topo.json`)
  // A mixed GeoJSON file comes in as one layer per geometry type, sharing their arcs.
  await mapshaper(
    '-i', input,
    '-o', topo, 'format=topojson', `quantization=${QUANTIZATION}`, 'fix-geometry', 'target=*',
  ) // prettier-ignore
  const topology = await readJson<{
    objects: Record<
      string,
      { type: 'GeometryCollection'; geometries: { type: string; properties: object }[] }
    >
  }>(topo)
  const objects: typeof topology.objects = {}
  for (const object of Object.values(topology.objects)) {
    const polygons = object.geometries.some((g) => g.type.endsWith('Polygon'))
    for (const g of object.geometries) {
      const { ID } = g.properties as { ID: number }
      g.properties = polygons
        ? { ...runs[ID].feature.properties, FROM: runs[ID].from, UNTIL: runs[ID].until }
        : { FROM: lines[ID].from, UNTIL: lines[ID].until }
    }
    objects[polygons ? 'polities' : 'lines'] = object
  }
  if (!objects.polities) throw new Error(`${name}: no polities`)
  objects.lines ??= { type: 'GeometryCollection', geometries: [] }
  await writeFile(join(OUT, `${name}.json`), JSON.stringify({ ...topology, objects }))
}

const periodsModule = (starts: number[], files: number[]) => `/**
 * The historical borders' time line, written by scripts/build-borders-data.ts
 * (don't edit it by hand). Years are astronomical (0 = 1 BCE).
 */

/** When each period of unchanged borders starts; each runs until the next, the last until BORDERS_END. */
// prettier-ignore
export const BORDER_PERIODS = [${starts.join(', ')}]

/** The base map shows today's borders from here on. */
export const BORDERS_END = ${END}

/** The first period in each file (public/data/borders/<name>.json); a file holds the periods until the next one's. */
// prettier-ignore
export const BORDER_FILES = [${files.join(', ')}]
`

const SOURCES = `Cliopatria ${CLIOPATRIA_VERSION}, Seshat Global History Databank
(https://github.com/Seshat-Global-History-Databank/cliopatria; Bennett et al. 2025,
Scientific Data, https://doi.org/10.1038/s41597-025-04516-9), licensed CC BY 4.0
(https://creativecommons.org/licenses/by/4.0/).
Changes (scripts/build-borders-data.ts): wrong names and late dates corrected
(scripts/lib/borderCorrections.ts); split into periods of unchanged borders;
overlaps given to the smaller polity; slivers removed; coastal strips narrower than
10 km that no polity was drawn over given to the polity they touch (found with
Natural Earth's public-domain 1:50m land); borders with unclaimed land drawn;
label points, tints and group names added; converted to TopoJSON.
`

await main()
