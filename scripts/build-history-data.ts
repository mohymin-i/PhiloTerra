/**
 * One-time (occasional) build of the self-hosted history dataset:
 * notable people (birth/death place + dates) and dated places/events from
 * Wikidata, written as 5°×5° tiles under public/data/history/.
 *
 * Querying Wikidata live for "people near here" is too slow for big cities,
 * so we precompute once and ship static files: zero runtime API calls.
 *
 *   node scripts/build-history-data.ts            # people + events
 *   node scripts/build-history-data.ts people     # just one dataset
 *
 * Data © Wikidata contributors, CC0.
 */
import { mkdir, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const ENDPOINT = 'https://query.wikidata.org/sparql'
const USER_AGENT = 'PhiloTerra-dataset-build/0.1 (personal non-commercial project)'
const OUT = join(import.meta.dirname, '..', 'public', 'data', 'history')
export const TILE_DEG = 5

const MIN_PEOPLE_SITELINKS = 20
const MIN_EVENT_SITELINKS = 8

type Binding = Record<string, { value: string } | undefined>

function sparqlDate(year: number): string {
  const sign = year < 0 ? '-' : ''
  return `"${sign}${String(Math.abs(year)).padStart(4, '0')}-01-01T00:00:00Z"^^xsd:dateTime`
}

/** Astronomical year from an xsd:dateTime ("-0752-04-13T…" is 753 BCE). */
function yearOf(value: string | undefined): number | null {
  const m = value?.match(/^(-?)(\d+)-/)
  return m ? (m[1] ? -1 : 1) * Number(m[2]) : null
}

function point(value: string | undefined): [number, number] | null {
  const m = value?.match(/^Point\(([-\d.eE]+) ([-\d.eE]+)\)$/)
  if (!m) return null
  const lon = Number(m[1])
  const lat = Number(m[2])
  return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? [lat, lon] : null
}

const round = (v: number) => Math.round(v * 1e4) / 1e4
const qid = (uri: string | undefined) => Number(uri?.replace(/^.*\/Q/, ''))

function peopleQuery(from: number, to: number): string {
  return `SELECT ?person ?label ?birth ?death ?bcoord ?dcoord ?links WHERE {
  ?person wdt:P569 ?birth .
  FILTER(?birth >= ${sparqlDate(from)} && ?birth < ${sparqlDate(to)})
  ?person wdt:P31 wd:Q5 ; wikibase:sitelinks ?links .
  FILTER(?links >= ${MIN_PEOPLE_SITELINKS})
  OPTIONAL { ?person wdt:P19/wdt:P625 ?bcoord }
  OPTIONAL { ?person wdt:P20/wdt:P625 ?dcoord }
  OPTIONAL { ?person wdt:P570 ?death }
  ?person rdfs:label ?label . FILTER(LANG(?label) = "en")
}`
}

function eventsQuery(from: number, to: number): string {
  return `SELECT ?item ?label ?date ?kind ?coord ?links WHERE {
  { ?item wdt:P585 ?date . BIND(0 AS ?kind) }
  UNION { ?item wdt:P580 ?date . BIND(0 AS ?kind) }
  UNION { ?item wdt:P571 ?date . BIND(1 AS ?kind) }
  FILTER(?date >= ${sparqlDate(from)} && ?date < ${sparqlDate(to)})
  ?item wikibase:sitelinks ?links .
  FILTER(?links >= ${MIN_EVENT_SITELINKS})
  ?item wdt:P625 ?coord .
  ?item rdfs:label ?label . FILTER(LANG(?label) = "en")
}`
}

async function runQuery(query: string): Promise<Binding[] | null> {
  for (let attempt = 0; attempt < 5; attempt++) {
    let res: Response
    try {
      res = await fetch(ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Accept: 'application/sparql-results+json',
          'User-Agent': USER_AGENT,
        },
        body: new URLSearchParams({ query }),
      })
    } catch (err) {
      // Network blip: back off and retry rather than losing the whole build.
      console.warn(`network error (${(err as Error).message}), retrying…`)
      await new Promise((r) => setTimeout(r, 10_000 * (attempt + 1)))
      continue
    }
    if (res.status === 429) {
      const wait = Number(res.headers.get('retry-after') ?? 30)
      await new Promise((r) => setTimeout(r, wait * 1000))
      continue
    }
    const text = await res.text()
    // A timeout comes back as a 500 or as truncated/non-JSON output.
    if (!res.ok) return null
    try {
      return JSON.parse(text).results.bindings
    } catch {
      return null
    }
  }
  return null
}

/** Runs a query over [from, to), halving the range whenever the server gives up. */
async function collect(
  name: string,
  build: (from: number, to: number) => string,
  from: number,
  to: number,
  out: Binding[],
): Promise<void> {
  const started = Date.now()
  const rows = await runQuery(build(from, to))
  if (rows) {
    out.push(...rows)
    console.log(
      `${name} ${from}..${to}: ${rows.length} rows (${((Date.now() - started) / 1000).toFixed(0)}s)`,
    )
    return
  }
  if (to - from <= 1) {
    console.warn(`${name} ${from}..${to}: failed even for a single year, skipping`)
    return
  }
  const mid = Math.floor((from + to) / 2)
  console.log(`${name} ${from}..${to}: too big, splitting at ${mid}`)
  await collect(name, build, from, mid, out)
  await collect(name, build, mid, to, out)
}

/** Initial chunk boundaries; dense where Wikidata has many entries. */
function boundaries(): number[] {
  const b = [-3500, -1000, -500, 0, 500, 1000, 1200, 1400]
  for (let y = 1500; y < 1800; y += 50) b.push(y)
  for (let y = 1800; y < 1900; y += 20) b.push(y)
  for (let y = 1900; y <= 2030; y += 10) b.push(y)
  return b
}

function tileKey(lat: number, lon: number): string {
  return `${Math.floor(lat / TILE_DEG)}_${Math.floor(lon / TILE_DEG)}`
}

type Row = (string | number | null)[]

async function writeTiles(
  dir: string,
  rows: Map<number, { row: Row; points: [number, number][] }>,
) {
  const tiles = new Map<string, Row[]>()
  for (const { row, points } of rows.values()) {
    const keys = new Set(points.map(([lat, lon]) => tileKey(lat, lon)))
    for (const k of keys) tiles.set(k, [...(tiles.get(k) ?? []), row])
  }
  await rm(dir, { recursive: true, force: true })
  await mkdir(dir, { recursive: true })
  for (const [k, list] of tiles) {
    list.sort((a, b) => (b.at(-1) as number) - (a.at(-1) as number))
    await writeFile(join(dir, `${k}.json`), JSON.stringify(list))
  }
  await writeFile(join(dir, 'index.json'), JSON.stringify([...tiles.keys()].sort()))
  console.log(`wrote ${rows.size} records in ${tiles.size} tiles to ${dir}`)
}

/** people row: [qid, name, birthYear, deathYear, bLat, bLon, dLat, dLon, sitelinks] */
async function buildPeople() {
  const all: Binding[] = []
  const b = boundaries()
  for (let i = 0; i < b.length - 1; i++) await collect('people', peopleQuery, b[i], b[i + 1], all)

  const people = new Map<number, { row: Row; points: [number, number][] }>()
  for (const x of all) {
    const id = qid(x.person?.value)
    const bc = point(x.bcoord?.value)
    const dc = point(x.dcoord?.value)
    if (!id || (!bc && !dc) || people.has(id)) continue
    const points = [bc, dc].filter((p): p is [number, number] => !!p)
    people.set(id, {
      points,
      row: [
        id,
        x.label!.value,
        yearOf(x.birth?.value),
        yearOf(x.death?.value),
        bc ? round(bc[0]) : null,
        bc ? round(bc[1]) : null,
        dc ? round(dc[0]) : null,
        dc ? round(dc[1]) : null,
        Number(x.links?.value ?? 0),
      ],
    })
  }
  await writeTiles(join(OUT, 'people'), people)
}

/** event row: [qid, name, year, kind (0 event, 1 founded/built), lat, lon, sitelinks] */
async function buildEvents() {
  const all: Binding[] = []
  const b = boundaries()
  for (let i = 0; i < b.length - 1; i++) await collect('events', eventsQuery, b[i], b[i + 1], all)

  const events = new Map<number, { row: Row; points: [number, number][] }>()
  for (const x of all) {
    const id = qid(x.item?.value)
    const c = point(x.coord?.value)
    const year = yearOf(x.date?.value)
    if (!id || !c || year === null) continue
    const prev = events.get(id)
    // Keep the earliest date if an item has several.
    if (prev && (prev.row[2] as number) <= year) continue
    events.set(id, {
      points: [c],
      row: [
        id,
        x.label!.value,
        year,
        Number(x.kind?.value),
        round(c[0]),
        round(c[1]),
        Number(x.links?.value ?? 0),
      ],
    })
  }
  await writeTiles(join(OUT, 'events'), events)
}

const which = process.argv[2]
if (!which || which === 'people') await buildPeople()
if (!which || which === 'events') await buildEvents()
