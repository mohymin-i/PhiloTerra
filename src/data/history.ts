/**
 * Reads the self-hosted history dataset (notable people and dated events),
 * built by scripts/build-history-data.ts into public/data/history/.
 * Tiles are 5°×5°; only tiles near the place are fetched, and filtering by
 * the time slider happens locally, so moving the slider costs nothing.
 */
import { DAY, fetchJson } from '../lib/fetcher'
import { bboxAround, distanceKm, tileKeysForBBox, type BBox } from '../lib/geo'
import { formatCalendarYear, nowYear } from '../time/time'

export const TILE_DEG = 5
type Kind = 'people' | 'events'

export interface Person {
  id: number
  name: string
  birth: number | null
  death: number | null
  bornAt: { lat: number; lon: number } | null
  diedAt: { lat: number; lon: number } | null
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

type PersonRow = [number, string, number | null, number | null, ...(number | null)[]]
type EventRow = [number, string, number, number, number, number, number]

function dataUrl(path: string): string {
  return new URL(`${import.meta.env.BASE_URL}data/history/${path}`, window.location.href).href
}

const indexes = new Map<Kind, Promise<Set<string>>>()

function tileIndex(kind: Kind): Promise<Set<string>> {
  const cached = indexes.get(kind)
  if (cached) return cached
  const p = fetchJson<string[]>(dataUrl(`${kind}/index.json`), { ttlMs: DAY }).then(
    (keys) => new Set(keys),
  )
  indexes.set(kind, p)
  // Forget a failed load, so the panel shows the error and "Try again" really retries.
  p.catch(() => {
    if (indexes.get(kind) === p) indexes.delete(kind)
  })
  return p
}

async function loadTiles<T>(kind: Kind, box: BBox): Promise<T[]> {
  const index = await tileIndex(kind)
  const keys = tileKeysForBBox(box, TILE_DEG).filter((k) => index.has(k))
  const tiles = await Promise.all(
    keys.map((k) => fetchJson<T[]>(dataUrl(`${kind}/${k}.json`), { ttlMs: 30 * DAY })),
  )
  return tiles.flat()
}

export function parsePerson(r: PersonRow): Person {
  const [id, name, birth, death, bLat, bLon, dLat, dLon, sitelinks] = r
  return {
    id,
    name,
    birth,
    death,
    bornAt: bLat != null && bLon != null ? { lat: bLat, lon: bLon } : null,
    diedAt: dLat != null && dLon != null ? { lat: dLat, lon: dLon } : null,
    sitelinks: sitelinks ?? 0,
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
  const seen = new Set<number>()
  const out: NearbyPerson[] = []
  for (const row of rows) {
    const p = parsePerson(row)
    if (seen.has(p.id)) continue
    seen.add(p.id)
    const near = (at: { lat: number; lon: number } | null) =>
      !!at && distanceKm(lat, lon, at.lat, at.lon) <= radiusKm
    const bornHere = near(p.bornAt)
    const diedHere = near(p.diedAt)
    if (bornHere || diedHere) out.push({ ...p, bornHere, diedHere })
  }
  return out.sort((a, b) => b.sitelinks - a.sitelinks)
}

/** Events within `radiusKm` of a point, most notable first. */
export async function eventsNear(lat: number, lon: number, radiusKm = 25): Promise<HistoryEvent[]> {
  const rows = await loadTiles<EventRow>('events', bboxAround(lat, lon, radiusKm))
  const seen = new Set<number>()
  return rows
    .map(parseEvent)
    .filter((e) => {
      if (seen.has(e.id)) return false
      seen.add(e.id)
      return distanceKm(lat, lon, e.lat, e.lon) <= radiusKm
    })
    .sort((a, b) => b.sitelinks - a.sitelinks)
}

/** Events in a bbox (for the map layer). */
export async function eventsInBBox(box: BBox): Promise<HistoryEvent[]> {
  const rows = await loadTiles<EventRow>('events', box)
  const seen = new Set<number>()
  return rows.map(parseEvent).filter((e) => !seen.has(e.id) && seen.add(e.id))
}

/**
 * How many years either side of the slider count as "around this time".
 * Narrow near the present, wider in the distant past where dates are coarse.
 */
export function timeWindow(year: number, now = nowYear()): number {
  return Math.min(500, Math.max(10, Math.abs(now - year) * 0.05))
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
