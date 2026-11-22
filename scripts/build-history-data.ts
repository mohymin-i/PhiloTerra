/**
 * Occasional build of the self-hosted history dataset: notable people
 * (birth/death place + dates) and dated places/events from Wikidata, written
 * as 5°×5° tiles under public/data/history/.
 *
 * Querying Wikidata live for "people near here" is too slow for big cities,
 * so we precompute and ship static files: zero runtime API calls. The build
 * uses QLever (University of Freiburg), a public Wikidata SPARQL endpoint
 * built for whole-database scans: each dataset is one query of seconds,
 * where the Wikidata Query Service would take hours of chunked queries.
 *
 *   node scripts/build-history-data.ts            # people + events
 *   node scripts/build-history-data.ts people     # just one dataset
 *
 * Data © Wikidata contributors, CC0.
 */
import { mkdir, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const ENDPOINT = 'https://qlever.dev/api/wikidata'
const OUT = join(import.meta.dirname, '..', 'public', 'data', 'history')
const TILE_DEG = 5

const MIN_PEOPLE_SITELINKS = 20
const MIN_EVENT_SITELINKS = 8

const PREFIXES = `PREFIX wd: <http://www.wikidata.org/entity/>
PREFIX wdt: <http://www.wikidata.org/prop/direct/>
PREFIX wikibase: <http://wikiba.se/ontology#>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
`

const PEOPLE_QUERY = `${PREFIXES}
SELECT ?item ?label ?birth ?death ?bcoord ?dcoord ?links WHERE {
  ?item wdt:P31 wd:Q5 .
  ?item wikibase:sitelinks ?links .
  FILTER(?links >= ${MIN_PEOPLE_SITELINKS})
  ?item rdfs:label ?label . FILTER(LANG(?label) = "en")
  OPTIONAL { ?item wdt:P569 ?birth }
  OPTIONAL { ?item wdt:P570 ?death }
  OPTIONAL { ?item wdt:P19 ?bp . ?bp wdt:P625 ?bcoord }
  OPTIONAL { ?item wdt:P20 ?dp . ?dp wdt:P625 ?dcoord }
}`

/** kind 0 = point in time / start time (an event), 1 = inception (founded, built). */
const EVENTS_QUERY = `${PREFIXES}
SELECT ?item ?label ?date ?kind ?coord ?links WHERE {
  { ?item wdt:P585 ?date . BIND(0 AS ?kind) }
  UNION { ?item wdt:P580 ?date . BIND(0 AS ?kind) }
  UNION { ?item wdt:P571 ?date . BIND(1 AS ?kind) }
  ?item wikibase:sitelinks ?links .
  FILTER(?links >= ${MIN_EVENT_SITELINKS})
  ?item wdt:P625 ?coord .
  ?item rdfs:label ?label . FILTER(LANG(?label) = "en")
}`

type Row = Record<string, string>

/** Runs a query and parses QLever's TSV output into rows keyed by variable name. */
async function query(sparql: string): Promise<Row[]> {
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const res = await fetch(`${ENDPOINT}?${new URLSearchParams({ query: sparql })}`, {
        headers: { Accept: 'text/tab-separated-values' },
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`)
      const [header, ...lines] = (await res.text()).split('\n').filter(Boolean)
      const vars = header.split('\t').map((v) => v.replace(/^\?/, ''))
      return lines.map((line) => {
        const cells = line.split('\t')
        return Object.fromEntries(vars.map((v, i) => [v, cells[i] ?? '']))
      })
    } catch (err) {
      console.warn(`query failed (${(err as Error).message}), retrying…`)
      await new Promise((r) => setTimeout(r, 10_000 * (attempt + 1)))
    }
  }
  throw new Error('query failed repeatedly')
}

const qid = (uri: string) => Number(uri.match(/\/Q(\d+)>$/)?.[1] ?? NaN)

/** "Plato"@en → Plato (with TSV/SPARQL escapes undone). */
function label(cell: string): string {
  const m = cell.match(/^"(.*)"(@[\w-]+)?$/)
  return (m ? m[1] : cell).replace(/\\(["\\tn])/g, (_, c) =>
    c === 't' ? '\t' : c === 'n' ? ' ' : c,
  )
}

/** Astronomical year from an xsd:dateTime ("-0752-04-13T…" is 753 BCE); null for unknowns. */
function yearOf(cell: string): number | null {
  const m = cell.match(/^"?(-?)(\d+)-\d\d-\d\dT/)
  return m ? (m[1] ? -1 : 1) * Number(m[2]) : null
}

function point(cell: string): [number, number] | null {
  const m = cell.match(/POINT\(([-\d.eE]+) ([-\d.eE]+)\)/i)
  if (!m) return null
  const lon = Number(m[1])
  const lat = Number(m[2])
  return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? [lat, lon] : null
}

const round = (v: number) => Math.round(v * 1e4) / 1e4
const intOf = (cell: string) => Number(cell.match(/-?\d+/)?.[0] ?? 0)

function tileKey(lat: number, lon: number): string {
  return `${Math.floor(lat / TILE_DEG)}_${Math.floor(Math.min(179.9999, lon) / TILE_DEG)}`
}

type Out = (string | number | null)[]

async function writeTiles(
  dir: string,
  records: Map<number, { row: Out; points: [number, number][] }>,
) {
  const tiles = new Map<string, Out[]>()
  for (const { row, points } of records.values()) {
    for (const k of new Set(points.map(([lat, lon]) => tileKey(lat, lon)))) {
      tiles.set(k, [...(tiles.get(k) ?? []), row])
    }
  }
  await rm(dir, { recursive: true, force: true })
  await mkdir(dir, { recursive: true })
  for (const [k, list] of tiles) {
    // Most notable first (sitelinks is the last column).
    list.sort((a, b) => (b.at(-1) as number) - (a.at(-1) as number))
    await writeFile(join(dir, `${k}.json`), JSON.stringify(list))
  }
  await writeFile(join(dir, 'index.json'), JSON.stringify([...tiles.keys()].sort()))
  console.log(`wrote ${records.size} records in ${tiles.size} tiles to ${dir}`)
}

/** people row: [qid, name, birthYear, deathYear, bLat, bLon, dLat, dLon, sitelinks] */
async function buildPeople() {
  const rows = await query(PEOPLE_QUERY)
  console.log(`people: ${rows.length} rows`)
  const people = new Map<number, { row: Out; points: [number, number][] }>()
  for (const x of rows) {
    const id = qid(x.item)
    // One row per combination of values; the first wins.
    if (!id || people.has(id)) continue
    const bc = point(x.bcoord)
    const dc = point(x.dcoord)
    const birth = yearOf(x.birth)
    const death = yearOf(x.death)
    if ((!bc && !dc) || (birth === null && death === null)) continue
    people.set(id, {
      points: [bc, dc].filter((p): p is [number, number] => !!p),
      row: [
        id,
        label(x.label),
        birth,
        death,
        bc ? round(bc[0]) : null,
        bc ? round(bc[1]) : null,
        dc ? round(dc[0]) : null,
        dc ? round(dc[1]) : null,
        intOf(x.links),
      ],
    })
  }
  await writeTiles(join(OUT, 'people'), people)
}

/** event row: [qid, name, year, kind (0 event, 1 founded/built), lat, lon, sitelinks] */
async function buildEvents() {
  const rows = await query(EVENTS_QUERY)
  console.log(`events: ${rows.length} rows`)
  const events = new Map<number, { row: Out; points: [number, number][] }>()
  for (const x of rows) {
    const id = qid(x.item)
    const c = point(x.coord)
    const year = yearOf(x.date)
    if (!id || !c || year === null) continue
    const prev = events.get(id)
    // Keep the earliest date when an item has several.
    if (prev && (prev.row[2] as number) <= year) continue
    events.set(id, {
      points: [c],
      row: [id, label(x.label), year, intOf(x.kind), round(c[0]), round(c[1]), intOf(x.links)],
    })
  }
  await writeTiles(join(OUT, 'events'), events)
}

const which = process.argv[2]
if (!which || which === 'people') await buildPeople()
if (!which || which === 'events') await buildEvents()
