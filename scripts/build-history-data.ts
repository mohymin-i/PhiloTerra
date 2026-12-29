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
 *   node scripts/build-history-data.ts overview   # the zoomed-out map's events, from the event tiles
 *
 * Data © Wikidata contributors, CC0.
 */
import { existsSync } from 'node:fs'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { OVERVIEW_TILE_DEG, overviewEvents, type EventRow } from './lib/eventsOverview.ts'
import { fetchWithRetry } from './lib/fetchRetry.ts'
import { changedNames, cleanText } from './lib/snapshot.ts'

const ENDPOINT = 'https://qlever.dev/api/wikidata'
const OUT = join(import.meta.dirname, '..', 'public', 'data', 'history')
const TILE_DEG = 5

const MIN_PEOPLE_SITELINKS = 20
const MIN_EVENT_SITELINKS = 8

const PREFIXES = `PREFIX wd: <http://www.wikidata.org/entity/>
PREFIX wdt: <http://www.wikidata.org/prop/direct/>
PREFIX p: <http://www.wikidata.org/prop/>
PREFIX psv: <http://www.wikidata.org/prop/statement/value/>
PREFIX psn: <http://www.wikidata.org/prop/statement/value-normalized/>
PREFIX pq: <http://www.wikidata.org/prop/qualifier/>
PREFIX wikibase: <http://wikiba.se/ontology#>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
PREFIX schema: <http://schema.org/>
`

/** Humans, without those whose existence is disputed, mythical characters, heroes and kings, deities and figures of scripture known from nothing else. */
const PEOPLE = `?item wdt:P31 wd:Q5 ; wikibase:sitelinks ?links .
  FILTER(?links >= ${MIN_PEOPLE_SITELINKS})
  MINUS {
    VALUES ?legend { wd:Q21070568 wd:Q4271324 wd:Q12334344 wd:Q6949213 wd:Q22988604 wd:Q979507 wd:Q18563354 }
    ?item wdt:P31 ?legend
  }`

/**
 * The sources of an item's name (see nameOf): its English label and its
 * label for all languages ("mul"), and for a person, the title of their
 * English Wikipedia article. An item with none of them is left out.
 */
const NAME = `OPTIONAL { ?item rdfs:label ?en . FILTER(LANG(?en) = "en") }
  OPTIONAL { ?item rdfs:label ?mul . FILTER(LANG(?mul) = "mul") }`
const TITLE = `OPTIONAL { ?article schema:about ?item ; schema:isPartOf <https://en.wikipedia.org/> ; schema:name ?title }`

const PEOPLE_QUERY = `${PREFIXES}
SELECT ?item ?title ?en ?mul ?bp ?bcoord ?dp ?dcoord ?links WHERE {
  ${PEOPLE}
  ${TITLE}
  ${NAME}
  FILTER(BOUND(?title) || BOUND(?en) || BOUND(?mul))
  OPTIONAL { ?item wdt:P19 ?bp . ?bp wdt:P625 ?bcoord }
  OPTIONAL { ?item wdt:P20 ?dp . ?dp wdt:P625 ?dcoord }
}`

const EVENTS = `?item wikibase:sitelinks ?links ; wdt:P625 ?coord .
  FILTER(?links >= ${MIN_EVENT_SITELINKS})`

const EVENTS_QUERY = `${PREFIXES}
SELECT ?item ?en ?mul ?coord ?links WHERE {
  ${EVENTS}
  ${NAME}
  FILTER(BOUND(?en) || BOUND(?mul))
  { ?item p:P585 ?s } UNION { ?item p:P580 ?s } UNION { ?item p:P571 ?s }
}`

/** The dates Wikidata ranks best for a property, with how precisely each is known. */
const datesQuery = (items: string, property: string) => `${PREFIXES}
SELECT DISTINCT ?item ?date ?precision ?circa WHERE {
  ${items}
  ?item p:${property} ?s . ?s a wikibase:BestRank ; psv:${property} ?v .
  ?v wikibase:timeValue ?date ; wikibase:timePrecision ?precision .
  OPTIONAL { ?s pq:P1480 ?circa . FILTER(?circa = wd:Q5727902) }
}`

/** What the places in question are, and how large, towns and other settlements apart. */
const kindsQuery = (places: string) => `${PREFIXES}
SELECT ?place (MAX(?m2) AS ?area) (GROUP_CONCAT(DISTINCT ?kind; SEPARATOR="|") AS ?kinds) WHERE {
  ${places}
  ?place wdt:P31 ?k . ?k rdfs:label ?kind . FILTER(LANG(?kind) = "en" || LANG(?kind) = "mul")
  OPTIONAL { ?place p:P2046/psn:P2046/wikibase:quantityAmount ?m2 }
  MINUS { ?place wdt:P31/wdt:P279* wd:Q486972 }
} GROUP BY ?place`

type Row = Record<string, string>

/** Runs a query and parses QLever's TSV output into rows keyed by variable name. */
async function query(sparql: string): Promise<Row[]> {
  const res = await fetchWithRetry(
    `${ENDPOINT}?${new URLSearchParams({ query: sparql })}`,
    { headers: { Accept: 'text/tab-separated-values' } },
    { delayMs: 10_000 },
  )
  const [header, ...lines] = (await res.text()).split('\n').filter(Boolean)
  const vars = header.split('\t').map((v) => v.replace(/^\?/, ''))
  return lines.map((line) => {
    const cells = line.split('\t')
    return Object.fromEntries(vars.map((v, i) => [v, cells[i] ?? '']))
  })
}

const qid = (uri: string) => Number(uri.match(/\/Q(\d+)>$/)?.[1] ?? NaN)

/** "Plato"@en → Plato (with TSV/SPARQL escapes undone). */
function label(cell: string): string {
  const m = cell.match(/^"(.*)"(@[\w-]+)?$/)
  return cleanText(
    (m ? m[1] : cell).replace(/\\(["\\tn])/g, (_, c) => (c === 't' || c === 'n' ? ' ' : c)),
  )
}

/**
 * An item's name. A person goes by their English Wikipedia title, without a
 * disambiguator ("Aílton (footballer, born 1973)" → Aílton): the name English
 * readers know ("Cardinal Richelieu"), and safer, as moving a page takes an
 * established account, while Wikidata labels, open to anyone, carry
 * vandalism a snapshot can catch ("Niki pls" for Niki Lauda). Places and
 * events keep their labels, which leave out what the map shows ("Terry",
 * not "Terry, Mississippi"). Failing those, the English label, then the one
 * for all languages ("mul"), where Wikidata is moving names that read the
 * same everywhere.
 */
function nameOf(row: Row): string {
  if (row.title) return label(row.title).replace(/ \([^)]*\)$/, '')
  return label(row.en || row.mul)
}

/** A year known exactly, or the first and last it may be ([1101, 1200] for "12th century"; [1350, 1350] for "c. 1350"). */
type DateCell = number | [number, number]
const firstOf = (d: DateCell) => (typeof d === 'number' ? d : d[0])
const lastOf = (d: DateCell) => (typeof d === 'number' ? d : d[1])

/**
 * A date's year or range of years, from an xsd:dateTime (in astronomical years
 * for dates known to the year: "-0752-04-13T…" is 753 BCE) and Wikidata's precision: 9 and up are years,
 * months and days, 8 a decade, 7 a century, 6 a millennium. Null for vaguer ones.
 */
function dateOf(row: Row): DateCell | null {
  const m = row.date.match(/^"?(-?)(\d+)-\d\d-\d\dT/)
  if (!m) return null
  const year = (m[1] ? -1 : 1) * Number(m[2])
  const precision = intOf(row.precision)
  if (precision >= 9) return row.circa ? [year, year] : year
  if (precision < 6) return null
  const size = 10 ** (9 - precision)
  // Vaguer dates keep Wikidata's own count, with no year 0: the 12th century (1200, or any
  // other year in it) is 1101–1200, the 5th BCE (-500) 500–401 BCE.
  const n = Math.abs(year)
  const first =
    precision === 8 ? Math.floor(n / size) * size : Math.floor((n - 1) / size) * size + 1
  const last = first + size - 1
  return year > 0 ? [Math.max(1, first), last] : [1 - last, Math.min(0, 1 - first)]
}

/** The dates that say the most: without the ranges that another, narrower date falls in. */
function narrowest(dates: DateCell[]): DateCell[] {
  const width = (d: DateCell) => (typeof d === 'number' ? -1 : d[1] - d[0])
  return dates.filter(
    (d) =>
      !dates.some((o) => width(o) < width(d) && firstOf(o) >= firstOf(d) && lastOf(o) <= lastOf(d)),
  )
}

/** Every item's dates for a property. */
async function datesOf(items: string, property: string): Promise<Map<number, DateCell[]>> {
  const dates = new Map<number, DateCell[]>()
  for (const row of await query(datesQuery(items, property))) {
    const date = dateOf(row)
    if (date !== null) dates.set(qid(row.item), [...(dates.get(qid(row.item)) ?? []), date])
  }
  console.log(`${property}: dates for ${dates.size} items`)
  return dates
}

/** One date for an item's several: the years from the first to the last they may be. */
function combined(dates: DateCell[] | undefined): DateCell | null {
  if (!dates) return null
  const best = narrowest(dates)
  const first = Math.min(...best.map(firstOf))
  const last = Math.max(...best.map(lastOf))
  return first === last && best.some((d) => typeof d === 'number') ? first : [first, last]
}

/** Kinds measured with their countryside, whose map point is their town, and nature. */
const POINTED_KINDS =
  /municipal|\bcity|\btown|village|commune|comune|settlement|locality|park|reserve|protected|wilderness|lake|dam|desert|crater/i
/** Kinds of place too large for their map point, when their area isn't known. */
const LARGE_KINDS =
  /\b(countr(y|ies)|states?|empire|kingdom|realm|duchy|caliphate|khanate|satrapy|(historic|historical|cultural|geographic) region|region|province|prefecture of Japan|county of England|ocean|sea|continent|civilization|peninsula)\b/i
/** Not places or events: languages, ages of the Earth, and places in stories. */
const NO_PLACE = /\blanguage(\||"|$)|(^|\||")(age|stage|period)(\||"|$)|fictional/i

/** Whether a place is too large for its map point to stand for it: someone "born in Japan" wasn't born at its middle. */
function isLarge({ area, kinds }: Row, maxKm2: number): boolean {
  return !!area && Number(area) / 1e6 >= maxKm2 && !POINTED_KINDS.test(kinds)
}

const idsOf = (rows: Row[]) => new Set(rows.map((row) => qid(row.place)))

function point(cell: string): [number, number] | null {
  const m = cell.match(/POINT\(([-\d.eE]+) ([-\d.eE]+)\)/i)
  if (!m) return null
  const lon = Number(m[1])
  const lat = Number(m[2])
  return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? [lat, lon] : null
}

const round = (v: number) => Math.round(v * 1e4) / 1e4
function intOf(cell: string): number {
  const m = cell.match(/-?\d+/)
  if (!m) throw new Error(`Expected an integer, got ${JSON.stringify(cell)}`)
  return Number(m[0])
}

function tileKey(lat: number, lon: number, deg: number): string {
  return `${Math.floor(lat / deg)}_${Math.floor(Math.min(179.9999, lon) / deg)}`
}

type Out = (string | DateCell | null)[]

async function writeTiles(
  dir: string,
  records: Map<number, { row: Out; points: [number, number][] }>,
  deg = TILE_DEG,
) {
  const tiles = new Map<string, Out[]>()
  for (const { row, points } of records.values()) {
    for (const k of new Set(points.map(([lat, lon]) => tileKey(lat, lon, deg)))) {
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

/** Stops if much has gone since the last build, and says what has been renamed. */
async function compareWithShipped(dir: string, records: Map<number, { row: Out }>) {
  const before = new Map<number, string>()
  if (existsSync(join(dir, 'index.json'))) {
    const read = async (name: string) =>
      JSON.parse(await readFile(join(dir, `${name}.json`), 'utf8'))
    for (const key of (await read('index')) as string[])
      for (const [id, name] of (await read(key)) as [number, string][]) before.set(id, name)
  }
  const notable = [...records].sort(
    (a, b) => (b[1].row.at(-1) as number) - (a[1].row.at(-1) as number),
  )
  const after = new Map(notable.map(([id, { row }]) => [id, row[1] as string]))
  console.log(changedNames(dir.split(/[\\/]/).at(-1)!, before, after))
}

/** No one is known to have lived longer (Jeanne Calment, 122): a longer life is a mistake or a legend. */
const LONGEST_LIFE = 122

/**
 * Birthplaces vandalised in Wikidata and not yet put right, by person: the
 * wrong place, and the place and point that their English Wikipedia article
 * and Wikidata give. A fix that finds the wrong place gone is reported, to be
 * removed.
 */
const BIRTHPLACES: Record<number, { wrong: number; place: number; point: string }> = {
  // Andy Murray: born in Glasgow, not in Chiriquí Province, Panama.
  10125: { wrong: 739651, place: 4093, point: 'POINT(-4.25 55.8611)' },
}

function fixBirthplaces(rows: Row[]) {
  for (const [id, fix] of Object.entries(BIRTHPLACES)) {
    const wrong = rows.filter((r) => qid(r.item) === Number(id) && qid(r.bp) === fix.wrong)
    if (wrong.length === 0)
      console.warn(`Q${id}'s birthplace is no longer Q${fix.wrong}: remove its fix`)
    for (const row of wrong) {
      row.bp = `<http://www.wikidata.org/entity/Q${fix.place}>`
      row.bcoord = fix.point
    }
  }
}

/** people row: [qid, name, birth, death, bLat, bLon, dLat, dLon, sitelinks], the dates as DateCells */
async function buildPeople() {
  const rows = await query(PEOPLE_QUERY)
  console.log(`people: ${rows.length} rows`)
  fixBirthplaces(rows)
  const births = await datesOf(PEOPLE, 'P569')
  const deaths = await datesOf(PEOPLE, 'P570')
  const kinds = await query(kindsQuery(`${PEOPLE} ?item wdt:P19|wdt:P20 ?place .`))
  const large = idsOf(
    kinds.filter(
      (x) =>
        isLarge(x, 1000) || (!x.area && LARGE_KINDS.test(x.kinds) && !POINTED_KINDS.test(x.kinds)),
    ),
  )
  const people = new Map<number, { row: Out; points: [number, number][] }>()
  const impossible: string[] = []
  // One row per combination of places: the first one that is known well enough.
  const placesOf = Map.groupBy(rows, (row) => qid(row.item))
  for (const [id, combinations] of placesOf) {
    const placeOf = (place: string, coord: string) =>
      combinations
        .filter((x) => !large.has(qid(x[place])))
        .map((x) => point(x[coord]))
        .find(Boolean) ?? null
    const bc = placeOf('bp', 'bcoord')
    const dc = placeOf('dp', 'dcoord')
    const birth = combined(births.get(id))
    const death = combined(deaths.get(id))
    if ((!bc && !dc) || (birth === null && death === null)) continue
    const [x] = combinations
    if (birth !== null && death !== null) {
      const [shortest, longest] = [firstOf(death) - lastOf(birth), lastOf(death) - firstOf(birth)]
      if (longest < 0 || shortest > LONGEST_LIFE) {
        impossible.push(`${nameOf(x)} (${birth} to ${death})`)
        continue
      }
    }
    people.set(id, {
      points: [bc, dc].filter((p): p is [number, number] => !!p),
      row: [
        id,
        nameOf(x),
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
  console.log(`left out for impossible lives: ${impossible.join('; ') || 'none'}`)
  await compareWithShipped(join(OUT, 'people'), people)
  await writeTiles(join(OUT, 'people'), people)
}

/**
 * Famous places whose date in Wikidata is another thing's: the Ottoman
 * conquest of Istanbul (founded as Byzantium, by tradition about 657 BCE), the
 * Khmer Empire's start for Angkor Wat, the end of work on the Colosseum (begun
 * about 72, opened in 80), and a date of Kabul's that nothing supports.
 */
const FOUNDED: Record<number, DateCell | null> = {
  406: [-656, -656],
  43473: [1101, 1200],
  10285: [72, 80],
  5838: null,
}

/** event row: [qid, name, date (a DateCell), kind (0 event, 1 founded/built), lat, lon, sitelinks] */
async function buildEvents() {
  const rows = await query(EVENTS_QUERY)
  console.log(`events: ${rows.length} rows`)
  // A point in time or a start is an event (0); an inception is a founding (1).
  const properties = [
    { kind: 0, dates: await datesOf(EVENTS, 'P585') },
    { kind: 0, dates: await datesOf(EVENTS, 'P580') },
    { kind: 1, dates: await datesOf(EVENTS, 'P571') },
  ]
  const kinds = await query(
    kindsQuery(
      `?place wikibase:sitelinks ?links ; wdt:P625 ?coord . FILTER(?links >= ${MIN_EVENT_SITELINKS})`,
    ),
  )
  const misplaced = idsOf(kinds.filter((x) => isLarge(x, 10_000) || NO_PLACE.test(x.kinds)))
  // A founding still to come, or an event centuries ahead, is a mistake or a story.
  const thisYear = new Date().getUTCFullYear()
  const latest = [thisYear + 200, thisYear]
  const events = new Map<number, { row: Out; points: [number, number][] }>()
  for (const x of rows) {
    const id = qid(x.item)
    const c = point(x.coord)
    if (!id || !c || events.has(id) || misplaced.has(id)) continue
    // The earliest date when an item has several, of those that say the most.
    const dated = properties.flatMap(({ kind, dates }) =>
      (dates.get(id) ?? []).map((date) => ({ kind, date })),
    )
    const best = narrowest(dated.map((d) => d.date))
    const [first] = dated
      .filter((d) => best.includes(d.date))
      .sort((a, b) => firstOf(a.date) - firstOf(b.date))
    if (!first || firstOf(first.date) > latest[first.kind] || FOUNDED[id] === null) continue
    events.set(id, {
      points: [c],
      row: [
        id,
        nameOf(x),
        FOUNDED[id] ?? first.date,
        first.kind,
        round(c[0]),
        round(c[1]),
        intOf(x.links),
      ],
    })
  }
  await compareWithShipped(join(OUT, 'events'), events)
  await writeTiles(join(OUT, 'events'), events)
  await buildOverview()
}

/** The events for the zoomed-out map, picked from the event tiles as they stand. */
async function buildOverview() {
  const dir = join(OUT, 'events')
  const readTile = async (name: string) =>
    JSON.parse(await readFile(join(dir, `${name}.json`), 'utf8'))
  const keys: string[] = await readTile('index')
  const rows: EventRow[] = (await Promise.all(keys.map(readTile))).flat()
  const picked = new Map<number, { row: Out; points: [number, number][] }>()
  for (const row of overviewEvents(rows)) {
    picked.set(row[0], { row, points: [[row[4], row[5]]] })
  }
  await writeTiles(join(OUT, 'events-overview'), picked, OVERVIEW_TILE_DEG)
}

const which = process.argv[2]
if (!which || which === 'people') await buildPeople()
if (!which || which === 'events') await buildEvents()
if (which === 'overview') await buildOverview()
