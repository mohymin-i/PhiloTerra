/**
 * Builds the self-hosted historical borders, public/data/borders/, from
 * Cliopatria, the Seshat Global History Databank's map of the world's states
 * from 3400 BCE to today (Bennett et al. 2025, Scientific Data,
 * doi:10.1038/s41597-025-04516-9; CC BY 4.0). Its polygons were traced from
 * historical atlases and regional sources onto one base map, about 7 km to a
 * pixel, and reviewed by Seshat's historians; each holds for a span of years,
 * and the map changes at the 508 years its sources depict. Its few errors
 * found so far are put right first (CORRECTIONS).
 *
 * Every span of years in which no border changes (a period) is cleaned into
 * a mosaic:
 *  1. mapshaper gives each overlap to the smaller polity and merges each
 *     polity's pieces (Cliopatria's states are drawn separately, so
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
 *   node scripts/build-borders-data.ts   # a few minutes
 *
 * mapshaper runs through npx at a pinned version, so the app doesn't depend on it.
 */
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { availableParallelism, tmpdir } from 'node:os'
import { join } from 'node:path'
import { inflateRawSync } from 'node:zlib'
import type { Feature, MultiLineString, MultiPolygon, Polygon, Position } from 'geojson'
import { borderFileName } from '../src/data/bordersShared.ts'
import { inRing, polygonParts } from '../src/lib/polygons.ts'
import { fetchWithRetry } from './lib/fetchRetry.ts'
import { mapshaper } from './lib/mapshaper.ts'
import { annotate, cutAtNecks, dropSlivers, ringWidth, type Polities } from './lib/mosaic.ts'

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
/** The base map shows today's borders, so the time line stops here. */
const END = 2000
/**
 * Unclaimed strips along a coast narrower than this, km, are the coast's
 * tracing error: about Cliopatria's pixel and a half (0.07°, ~7 km).
 */
const FRINGE_KM = 10
/** A file holds consecutive periods until their polygons add up to about this many points. */
const MAX_VERTICES = 60_000

/** Cliopatria's years count BCE as negative with no year 0; the app's are astronomical (0 = 1 BCE). */
const astronomical = (year: number) => (year < 0 ? year + 1 : year)

/**
 * Cliopatria's errors put right: land it gives one polity (`name`) that
 * belonged to another (`to`) for a span of astronomical years (`until`
 * exclusive). The polity's records in that span are handed over whole, so
 * each correction must cover only records of the land in question.
 */
const CORRECTIONS = [
  // Cliopatria leaves the Boulonnais (its only County of Auvergne after 1440)
  // to its counts, the La Tour d'Auvergne, until 1502. The Treaty of Arras
  // (1435) made it a fief of the Duke of Burgundy, and Louis XI annexed it to
  // the royal domain in February 1477, giving the count the Lauragais for it.
  { name: 'County of Auvergne', from: 1440, until: 1477, to: 'Duchy of Burgundy' },
  { name: 'County of Auvergne', from: 1477, until: 1502, to: 'Kingdom of France' },
  // Cliopatria starts the Tokugawa shogunate with the Battle of Sekigahara
  // (1600); Tokugawa Ieyasu was made shōgun on 24 March 1603.
  { name: 'Tokugawa Shogunate', from: 1600, until: 1603, to: 'Warring States Japan' },
]

/** A polity's borders for a span of years. */
interface Row {
  name: string
  /** Astronomical years: from `from` to just before `until`. */
  from: number
  until: number
  wiki: string | null
  /** The groups it belongs to (their names, in brackets). */
  groups: string[]
  geometry: Polygon | MultiPolygon
}

/**
 * A group of polities for a span of years: an empire, kingdom or
 * confederation made of them (POLITY), or an alliance or a nominal
 * overlordship between them (RELATION).
 */
interface Group {
  name: string
  type: 'POLITY' | 'RELATION'
  from: number
  until: number
  wiki: string | null
  members: string[]
  /** Groups this one belongs to in turn. */
  groups: string[]
}

/** What the app gets for each polity (src/data/borders.ts, BorderProps). */
interface PolityInfo {
  NAME: string
  WIKI: string | null
  /** Empires, kingdoms or confederations it was part of. */
  PARTOF?: { name: string; wiki: string | null }[]
  /** Alliances and nominal overlords. */
  TIES?: string[]
  /** The years Cliopatria gives these borders for (astronomical; `until` exclusive). */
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

/** The one file in a zip archive with this extension (Cliopatria ships one GeoJSON). */
function unzip(zip: Buffer, extension: string): Buffer {
  let end = zip.length - 22
  while (end >= 0 && zip.readUInt32LE(end) !== 0x06054b50) end--
  if (end < 0) throw new Error('Not a zip archive')
  let entry = zip.readUInt32LE(end + 16)
  for (let i = zip.readUInt16LE(end + 10); i > 0; i--) {
    if (zip.readUInt32LE(entry) !== 0x02014b50) throw new Error('Damaged zip directory')
    const method = zip.readUInt16LE(entry + 10)
    const size = zip.readUInt32LE(entry + 20)
    const nameLength = zip.readUInt16LE(entry + 28)
    const local = zip.readUInt32LE(entry + 42)
    const name = zip.toString('utf8', entry + 46, entry + 46 + nameLength)
    if (name.endsWith(extension)) {
      const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28)
      const data = zip.subarray(start, start + size)
      if (method === 0) return data
      if (method === 8) return inflateRawSync(data)
      throw new Error(`${name}: unsupported zip compression ${method}`)
    }
    entry += 46 + nameLength + zip.readUInt16LE(entry + 30) + zip.readUInt16LE(entry + 32)
  }
  throw new Error(`No ${extension} file in the archive`)
}

const readJson = async <T>(file: string) => JSON.parse(await readFile(file, 'utf8')) as T
const collection = (features: unknown[]) => ({ type: 'FeatureCollection', features })

/** Cliopatria's polities (rows without components) and groups (rows made of others). */
function readCliopatria(text: string): { rows: Row[]; groups: Group[] } {
  const source = JSON.parse(text) as {
    features: Feature<
      Polygon | MultiPolygon | null,
      {
        Name: string
        FromYear: number
        ToYear: number
        Type: 'POLITY' | 'RELATION'
        Wikipedia: string
        Components: string
        MemberOf: string
      }
    >[]
  }
  const rows: Row[] = []
  const groups: Group[] = []
  const list = (value: string) => (value ? value.split(';') : [])
  for (const { properties: p, geometry } of source.features) {
    const span = { from: astronomical(p.FromYear), until: astronomical(p.ToYear) + 1 }
    const wiki = wikiTitle(p.Wikipedia)
    if (p.Components) {
      // A group: its members' rows carry the shapes.
      const { Name: name, Type: type } = p
      groups.push({
        name,
        type,
        ...span,
        wiki,
        members: list(p.Components),
        groups: list(p.MemberOf),
      })
      continue
    }
    if (!geometry) throw new Error(`${p.Name} (${p.FromYear}–${p.ToYear}) has no shape`)
    rows.push({ name: p.Name, ...span, wiki, groups: list(p.MemberOf), geometry })
  }
  const names = new Set(groups.map((g) => g.name))
  for (const { name, groups: of } of [...rows, ...groups]) {
    for (const g of of) if (!names.has(g)) throw new Error(`${name}: unknown group ${g}`)
  }
  return { rows: corrected(rows), groups }
}

/**
 * The records with CORRECTIONS made: a record that runs past a correction's
 * years is split there, and the part inside goes to the other polity, with
 * that polity's details from its record nearest in time. A correction that
 * finds nothing to change (a new Cliopatria release) stops the build.
 */
function corrected(rows: Row[]): Row[] {
  for (const c of CORRECTIONS) {
    const overlaps = (r: Row) => r.from < c.until && c.from < r.until
    const targets = rows.filter((r) => r.name === c.to)
    if (!rows.some((r) => r.name === c.name && overlaps(r)) || targets.length === 0) {
      throw new Error(`Correction ${c.name} → ${c.to} (${c.from}–${c.until}) finds no records`)
    }
    const apart = (r: Row) => Math.max(0, r.from - c.until + 1, c.from - r.until + 1)
    const like = targets.reduce((a, b) => (apart(b) < apart(a) ? b : a))
    rows = rows.flatMap((r) => {
      if (r.name !== c.name || !overlaps(r)) return [r]
      const from = Math.max(r.from, c.from)
      const until = Math.min(r.until, c.until)
      return [
        ...(r.from < from ? [{ ...r, until: from }] : []),
        { ...r, from, until, name: c.to, wiki: like.wiki, groups: like.groups },
        ...(until < r.until ? [{ ...r, from: until }] : []),
      ]
    })
  }
  return rows
}

/**
 * Cliopatria's Wikipedia field as an English Wikipedia title. A few are
 * links to another language's Wikipedia instead, kept as an interlanguage
 * title ("id:Kesultanan Sambaliung"), which English Wikipedia sends on.
 */
function wikiTitle(value: string): string | null {
  const text = value.trim()
  const link = /^(?:https?:\/\/)?([a-z-]+)\.wikipedia\.org\/wiki\/(.+)$/.exec(text)
  if (!link) return text || null
  const title = decodeURIComponent(link[2]).replace(/_/g, ' ')
  return link[1] === 'en' ? title : `${link[1]}:${title}`
}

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

/** One period's mosaic: polities, and the borders to draw. */
async function buildPeriod(
  dir: string,
  active: Row[],
): Promise<{ polities: Polities; lines: Position[][] }> {
  const at = (name: string) => join(dir, name)
  // 1. Overlaps to the smaller polity, one feature per polity, slivers out.
  await writeFile(
    at('active.json'),
    JSON.stringify(
      collection(
        active.map((r) => ({
          type: 'Feature',
          properties: { NAME: r.name },
          geometry: r.geometry,
        })),
      ),
    ),
  )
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
  const owner = new Map<string, number>()
  polities.features.forEach((f, i) => {
    for (const rings of polygonParts(f.geometry)) {
      for (const ring of rings) for (const p of ring) owner.set(`${p[0]},${p[1]}`, i)
    }
  })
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
        const touching = new Map<number, number>()
        for (const p of piece) {
          const i = owner.get(`${p[0]},${p[1]}`)
          if (i !== undefined) touching.set(i, (touching.get(i) ?? 0) + 1)
        }
        const best = [...touching].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]
        // A strip touching no polity is just a sliver of unclaimed land: no border to draw.
        if (best && best[1] >= 2) extra[best[0]].push([piece])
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

async function main() {
  const work = await mkdtemp(join(tmpdir(), 'philoterra-borders-'))
  try {
    console.log(`Fetching Cliopatria ${CLIOPATRIA_VERSION} and Natural Earth's land…`)
    const zip = Buffer.from(await (await fetchWithRetry(CLIOPATRIA)).arrayBuffer())
    const { rows, groups } = readCliopatria(unzip(zip, '.geojson').toString('utf8'))
    await writeFile(join(work, 'land.json'), await (await fetchWithRetry(LAND)).text())

    const boundaries = [...new Set(rows.flatMap((r) => [r.from, r.until]))]
      .filter((y) => y < END)
      .sort((a, b) => a - b)
    const starts = boundaries.filter((y) => rows.some((r) => r.from <= y && y < r.until))
    // The app takes each period to run until the next one starts.
    const gap = boundaries.find((y) => y > starts[0] && !starts.includes(y))
    if (gap !== undefined)
      throw new Error(`No polity is mapped from ${gap}: the time line has a gap`)
    console.log(`${rows.length} polity records, ${starts.length} periods to ${END}`)

    const active = starts.map((start) => rows.filter((r) => r.from <= start && start < r.until))
    let done = 0
    const built = await pool(starts, availableParallelism(), async (_, i) => {
      const dir = join(work, `p${i}`)
      await mkdir(dir)
      const result = await buildPeriod(dir, active[i])
      await rm(dir, { recursive: true, force: true })
      if (++done % 50 === 0) console.log(`  ${done} of ${starts.length} periods`)
      return result
    })

    // In order: tints carried over, Cliopatria's details attached.
    const periods: PeriodResult[] = []
    let tints = new Map<string, number>()
    built.forEach(({ polities, lines }, i) => {
      const start = starts[i]
      const end = boundaries.find((y) => y > start) ?? END
      annotate(polities, tints)
      tints = new Map(polities.features.map((f) => [f.properties.NAME!, f.properties.COLOR!]))
      // A polity can have several records at once (one handed it by a correction).
      const byName = Map.groupBy(active[i], (r) => r.name)
      const groupsThen = groups.filter((g) => g.from <= start && start < g.until)
      const features = polities.features.map((f) => {
        const p = f.properties
        const records = byName.get(p.NAME!)
        if (!records) throw new Error(`${p.NAME} in ${start}: no record`)
        const [row] = records
        const info: PolityInfo = {
          NAME: row.name,
          WIKI: row.wiki,
          ...memberships(row, groupsThen),
          // The years all its records hold: its borders change when any ends.
          SPAN: [Math.max(...records.map((r) => r.from)), Math.min(...records.map((r) => r.until))],
          COLOR: p.COLOR!,
          LABEL_X: p.LABEL_X!,
          LABEL_Y: p.LABEL_Y!,
          AREA: p.AREA!,
        }
        return { type: 'Feature' as const, geometry: f.geometry, properties: info }
      })
      periods.push({ start, end, polities: features, lines })
    })

    // Files of consecutive periods.
    await rm(OUT, { recursive: true, force: true })
    await mkdir(OUT, { recursive: true })
    const files: number[] = []
    let first = 0
    while (first < periods.length) {
      let last = first
      let vertices = 0
      const seen = new Set<string>()
      for (; last < periods.length; last++) {
        let added = vertexCount(periods[last].lines)
        for (const f of periods[last].polities) {
          const key = JSON.stringify(f.geometry.coordinates)
          if (!seen.has(key)) added += vertexCount(f.geometry.coordinates)
          seen.add(key)
        }
        if (last > first && vertices + added > MAX_VERTICES) break
        vertices += added
      }
      files.push(periods[first].start)
      await writeChunk(work, periods.slice(first, last))
      first = last
    }

    await writeFile(PERIODS_MODULE, periodsModule(starts, files))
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
Changes (scripts/build-borders-data.ts): split into periods of unchanged borders;
overlaps given to the smaller polity; slivers removed; coastal strips narrower than
10 km that no polity was drawn over given to the polity they touch (found with
Natural Earth's public-domain 1:50m land); borders with unclaimed land drawn;
label points, tints and group names added; converted to TopoJSON.
`

await main()
