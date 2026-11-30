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
type Kind = 'people' | 'events'

export interface Person {
  id: number
  name: string
  birth: number | null
  death: number | null
  bornAt: LatLon | null
  diedAt: LatLon | null
  sitelinks: number
}

export interface HistoryEvent {
  id: number
  name: string
  year: number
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
  number | null,
  number | null,
  number | null,
  number | null,
  number | null,
  number | null,
  number,
]
/** [id, name, year, kind (1 = founded), lat, lon, sitelinks] */
type EventRow = [number, string, number, number, number, number, number]

/** The keys of the tiles that exist, per dataset (most of the globe is empty). */
const tileIndexes: Record<Kind, () => Promise<Set<string>>> = {
  people: loadOnce(() => loadIndex('people')),
  events: loadOnce(() => loadIndex('events')),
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
  const keys = tileKeysForBBox(box, TILE_DEG).filter((k) => index.has(k))
  return (await Promise.all(keys.map((k) => loadTile<T>(kind, k)))).flat()
}

/** A record near a tile edge is stored in every tile it touches; keep one copy. */
function uniqueById<T extends { id: number }>(list: T[]): T[] {
  return [...new Map(list.map((x) => [x.id, x])).values()]
}

const byNotability = (a: { sitelinks: number }, b: { sitelinks: number }) =>
  b.sitelinks - a.sitelinks

export function parsePerson(r: PersonRow): Person {
  const [id, name, birth, death, bLat, bLon, dLat, dLon, sitelinks] = r
  return {
    id,
    name,
    birth,
    death,
    bornAt: bLat != null && bLon != null ? { lat: bLat, lon: bLon } : null,
    diedAt: dLat != null && dLon != null ? { lat: dLat, lon: dLon } : null,
    sitelinks,
  }
}

export function parseEvent(r: EventRow): HistoryEvent {
  const [id, name, year, kind, lat, lon, sitelinks] = r
  return { id, name, year, kind: kind === 1 ? 'founded' : 'event', lat, lon, sitelinks }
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

/** Events in a bbox (for the map layer), most notable first. */
export async function eventsInBBox(box: BBox): Promise<HistoryEvent[]> {
  const rows = await loadTiles<EventRow>('events', box)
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

/** Whether a person was alive (or close to it) at the given year. */
export function personAround(p: Person, year: number, window = timeWindow(year)): boolean {
  if (p.birth === null && p.death === null) return false
  const start = p.birth ?? p.death! - 60
  const end = p.death ?? Math.min(p.birth! + 90, nowYear())
  return year >= start - window && year <= end + window
}

export function lifespan(p: { birth: number | null; death: number | null }): string {
  const b = p.birth !== null ? formatCalendarYear(p.birth) : '?'
  const d = p.death !== null ? formatCalendarYear(p.death) : ''
  return `${b}–${d}`
}

/** People around a year (computes the time window once for the whole list). */
export function peopleAround<T extends Person>(list: T[], year: number): T[] {
  const window = timeWindow(year)
  return list.filter((p) => personAround(p, year, window))
}

/** Events around a year (computes the time window once for the whole list). */
export function eventsAround<T extends HistoryEvent>(list: T[], year: number): T[] {
  const window = timeWindow(year)
  return list.filter((e) => eventAround(e, year, window))
}

export function eventAround(e: HistoryEvent, year: number, window = timeWindow(year)): boolean {
  return Math.abs(e.year - year) <= window
}
