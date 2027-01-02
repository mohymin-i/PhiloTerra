/**
 * Reads the self-hosted history dataset (notable people and dated events),
 * built by scripts/build-history-data.ts into public/data/history/.
 * Tiles are 5°×5°; only tiles near the place are fetched, and filtering by
 * the time slider happens locally, so moving the slider costs nothing.
 */
import { DAY, fetchJson } from '../lib/fetcher'
import { bboxAround, distanceKm, tileKeysForBBox, type BBox, type LatLon } from '../lib/geo'
import { clamp } from '../lib/math'
import { dataUrl, loadOnce } from '../lib/selfHosted'
import { formatCalendarYear, nowYear } from '../time/time'

export const TILE_DEG = 5
/** 'events-overview' has only the notable events of each area and time, for the zoomed-out map. */
type Kind = 'people' | 'events' | 'events-overview'
/** Tile sizes, as scripts/build-history-data.ts writes them. */
const TILE_SIZES: Record<Kind, number> = {
  people: TILE_DEG,
  events: TILE_DEG,
  'events-overview': 10,
}

/** When something happened, as closely as it is known: the first and last year it may have. */
export interface HistoricDate {
  from: number
  to: number
  /** The year is an estimate ("c. 1350"). */
  circa: boolean
}

/** A date as the dataset writes it: a year, or [first, last] ([1350, 1350] for "c. 1350"). */
type DateCell = number | [number, number]

export interface Person {
  id: number
  name: string
  birth: HistoricDate | null
  death: HistoricDate | null
  bornAt: LatLon | null
  diedAt: LatLon | null
  sitelinks: number
}

export interface HistoryEvent {
  id: number
  name: string
  date: HistoricDate
  /** 'event' = happened then; 'founded' = founded, built or established then. */
  kind: 'event' | 'founded'
  lat: number
  lon: number
  sitelinks: number
}

/** [id, name, birth, death, birth lat, birth lon, death lat, death lon, sitelinks] */
type PersonRow = [
  number,
  string,
  DateCell | null,
  DateCell | null,
  number | null,
  number | null,
  number | null,
  number | null,
  number,
]
/** [id, name, date, kind (1 = founded), lat, lon, sitelinks] */
type EventRow = [number, string, DateCell, number, number, number, number]

/** The keys of the tiles that exist, per dataset (most of the globe is empty). */
const tileIndexes: Record<Kind, () => Promise<Set<string>>> = {
  people: loadOnce(() => loadIndex('people')),
  events: loadOnce(() => loadIndex('events')),
  'events-overview': loadOnce(() => loadIndex('events-overview')),
}

async function loadIndex(kind: Kind): Promise<Set<string>> {
  return new Set(await fetchJson<string[]>(dataUrl(`history/${kind}/index.json`), { ttlMs: DAY }))
}

/** Loads the people index ahead of the first place (see LayerDef.preload). */
export const preloadPeopleIndex = () => tileIndexes.people()

/** Loads the events index ahead of the first place (see LayerDef.preload). */
export const preloadEventsIndex = () => tileIndexes.events()

/** One tile's rows, most notable first. */
function loadTile<T>(kind: Kind, key: string): Promise<T[]> {
  return fetchJson<T[]>(dataUrl(`history/${kind}/${key}.json`), { ttlMs: 30 * DAY })
}

async function loadTiles<T>(kind: Kind, box: BBox): Promise<T[]> {
  const index = await tileIndexes[kind]()
  const keys = tileKeysForBBox(box, TILE_SIZES[kind]).filter((k) => index.has(k))
  return (await Promise.all(keys.map((k) => loadTile<T>(kind, k)))).flat()
}

/** A record near a tile edge is stored in every tile it touches; keep one copy. */
function uniqueById<T extends { id: number }>(list: T[]): T[] {
  return [...new Map(list.map((x) => [x.id, x])).values()]
}

const byNotability = (a: { sitelinks: number }, b: { sitelinks: number }) =>
  b.sitelinks - a.sitelinks

export function parseDate(cell: DateCell): HistoricDate {
  return typeof cell === 'number'
    ? { from: cell, to: cell, circa: false }
    : { from: cell[0], to: cell[1], circa: cell[0] === cell[1] }
}

export function parsePerson(r: PersonRow): Person {
  const [id, name, birth, death, bLat, bLon, dLat, dLon, sitelinks] = r
  return {
    id,
    name,
    birth: birth === null ? null : parseDate(birth),
    death: death === null ? null : parseDate(death),
    bornAt: bLat != null && bLon != null ? { lat: bLat, lon: bLon } : null,
    diedAt: dLat != null && dLon != null ? { lat: dLat, lon: dLon } : null,
    sitelinks,
  }
}

export function parseEvent(r: EventRow): HistoryEvent {
  const [id, name, date, kind, lat, lon, sitelinks] = r
  return {
    id,
    name,
    date: parseDate(date),
    kind: kind === 1 ? 'founded' : 'event',
    lat,
    lon,
    sitelinks,
  }
}

export interface NearbyPerson extends Person {
  bornHere: boolean
  diedHere: boolean
}

/** People born or died within `radiusKm` of a point, most notable first. */
export async function peopleNear(lat: number, lon: number, radiusKm = 25): Promise<NearbyPerson[]> {
  const rows = await loadTiles<PersonRow>('people', bboxAround(lat, lon, radiusKm))
  const near = (at: LatLon | null) => !!at && distanceKm(lat, lon, at.lat, at.lon) <= radiusKm
  return uniqueById(rows.map(parsePerson))
    .map((p) => ({ ...p, bornHere: near(p.bornAt), diedHere: near(p.diedAt) }))
    .filter((p) => p.bornHere || p.diedHere)
    .sort(byNotability)
}

/** Events within `radiusKm` of a point, most notable first. */
export async function eventsNear(lat: number, lon: number, radiusKm = 25): Promise<HistoryEvent[]> {
  const rows = await loadTiles<EventRow>('events', bboxAround(lat, lon, radiusKm))
  return uniqueById(rows.map(parseEvent))
    .filter((e) => distanceKm(lat, lon, e.lat, e.lon) <= radiusKm)
    .sort(byNotability)
}

/** Events in a bbox (for the map layer), most notable first: all of them, or only the notable ones. */
export async function eventsInBBox(box: BBox, notableOnly: boolean): Promise<HistoryEvent[]> {
  const rows = await loadTiles<EventRow>(notableOnly ? 'events-overview' : 'events', box)
  return uniqueById(rows.map(parseEvent)).sort(byNotability)
}

/** Keys of all event tiles (for picking one at random). */
export async function eventTileKeys(): Promise<string[]> {
  return [...(await tileIndexes.events())]
}

/** One tile's events, most notable first. */
export async function eventTile(key: string): Promise<HistoryEvent[]> {
  return (await loadTile<EventRow>('events', key)).map(parseEvent)
}

/**
 * How many years either side of the slider count as "around this time".
 * Narrow near the present, wider in the distant past where dates are coarse.
 */
export function timeWindow(year: number, now = nowYear()): number {
  return clamp(Math.abs(now - year) * 0.05, 10, 500)
}

/** The age by which nearly everyone has died: someone born longer ago isn't taken for alive. */
const OLDEST_AGE = 110

/** Whether a person was alive (or close to it) at the given year. */
export function personAround(p: Person, year: number, window = timeWindow(year)): boolean {
  if (!p.birth && !p.death) return false
  const start = p.birth?.from ?? p.death!.from - 60
  const end = p.death?.to ?? Math.min(p.birth!.to + 90, nowYear())
  return year >= start - window && year <= end + window
}

const ordinal = (n: number) => {
  const teen = n % 100 >= 11 && n % 100 <= 13
  return `${n}${(!teen && ['', 'st', 'nd', 'rd'][n % 10]) || 'th'}`
}

/** "1519", "44 BCE", "c. 1350", "1550s", "12th century", "2nd millennium BCE", "1135/1138". */
export function formatHistoricDate({ from, to, circa }: HistoricDate): string {
  if (from === to) return `${circa ? 'c. ' : ''}${formatCalendarYear(from)}`
  // Centuries and decades as people count them, with no year 0.
  const bce = to <= 0
  const [first, last] = bce ? [1 - to, 1 - from] : [from, to]
  const era = bce ? ' BCE' : ''
  if (last - first === 9 && first % 10 === 0) return `${first}s${era}`
  if (last - first === 99 && last % 100 === 0) return `${ordinal(last / 100)} century${era}`
  if (last - first === 999 && last % 1000 === 0) return `${ordinal(last / 1000)} millennium${era}`
  return `${formatCalendarYear(from)}/${formatCalendarYear(to)}`
}

/** "1452–1519"; "1950–" for the living; "?" for a date no one recorded. */
export function lifespan(p: Pick<Person, 'birth' | 'death'>, now = nowYear()): string {
  const living = !p.death && p.birth && now - p.birth.to < OLDEST_AGE
  const birth = p.birth ? formatHistoricDate(p.birth) : '?'
  return `${birth}–${p.death ? formatHistoricDate(p.death) : living ? '' : '?'}`
}

/** People around a year (computes the time window once for the whole list). */
export function peopleAround<T extends Person>(list: T[], year: number): T[] {
  const window = timeWindow(year)
  return list.filter((p) => personAround(p, year, window))
}

/** In date order, with those known only roughly (a century, say) after those known closely. */
export function byDate(year: number): (a: HistoryEvent, b: HistoryEvent) => number {
  const close = 2 * timeWindow(year)
  const rough = (e: HistoryEvent) => Number(openYears(e) > close)
  return (a, b) => rough(a) - rough(b) || a.date.from - b.date.from
}

/** Events around a year (computes the time window once for the whole list). */
export function eventsAround<T extends HistoryEvent>(list: T[], year: number): T[] {
  const window = timeWindow(year)
  return list.filter((e) => eventAround(e, year, window))
}

/** How many years an event's date leaves open: 0 for a known year, 99 for a century. */
const openYears = ({ date }: HistoryEvent) => date.to - date.from

/** Dates known to the century count at any time; vaguer ones only where time is counted that coarsely. */
const LEAST_CLOSE = 100

/**
 * Whether an event may have happened around a year. A date too vague to say
 * so doesn't count: "2nd millennium" (the Altare della Patria, begun in 1885)
 * tells nothing about 1492, though "3rd millennium BCE" does about 2500 BCE.
 */
export function eventAround(e: HistoryEvent, year: number, window = timeWindow(year)): boolean {
  if (openYears(e) > Math.max(LEAST_CLOSE, 5 * window)) return false
  return year >= e.date.from - window && year <= e.date.to + window
}
