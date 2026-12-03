/**
 * Mirrors the shareable parts of app state into the URL hash so any view
 * (place, moment, layers) can be bookmarked or sent to someone.
 *
 *   #v=lat,lon,zoom&p=lat,lon&t=1492.5&m=h&l=graticule,wiki
 */
import { DEEP_TIME_RELEASED } from '../features'
import { wrapLongitude, type LatLon } from '../lib/geo'
import { HISTORICAL_MIN_YEAR, YEAR_LIMIT, type TimeMode } from '../time/time'
import type { MapView, Place, Target } from './store'

export interface UrlState {
  view?: MapView
  place?: Place
  year?: number
  timeMode?: TimeMode
  activeLayers?: string[]
}

function numbers(value: string | null, count: number): number[] | null {
  if (!value) return null
  const parts = value.split(',').map(Number)
  return parts.length === count && parts.every(Number.isFinite) ? parts : null
}

/**
 * A point the map can show, or null. MapLibre throws on latitudes beyond
 * ±90, so a hand-edited link must not reach it; longitudes are wrapped.
 */
function position(lat: number, lon: number): LatLon | null {
  return lat < -90 || lat > 90 ? null : { lat, lon: wrapLongitude(lon) }
}

export function readUrlState(hash: string): UrlState {
  const params = new URLSearchParams(hash.replace(/^#/, ''))
  const state: UrlState = {}

  const v = numbers(params.get('v'), 3)
  const center = v && position(v[0], v[1])
  if (v && center) state.view = { ...center, zoom: v[2] }

  const p = numbers(params.get('p'), 2)
  const at = p && position(p[0], p[1])
  if (at) state.place = at

  // While deep time is shelved (src/features.ts), a link into it keeps the current moment.
  const deepTime = DEEP_TIME_RELEASED
  const t = numbers(params.get('t'), 1)?.[0]
  if (t !== undefined && (deepTime || t >= HISTORICAL_MIN_YEAR) && t < YEAR_LIMIT) state.year = t

  const m = params.get('m')
  if (m === 'h') state.timeMode = 'historical'
  if (m === 'g' && deepTime) state.timeMode = 'geologic'

  const l = params.get('l')
  if (l !== null) state.activeLayers = l.split(',').filter(Boolean)

  return state
}

/** Where a saved or shared hash should take the app; missing parts keep the current state. */
export function targetFromHash(hash: string, currentView: MapView): Target {
  const u = readUrlState(hash)
  return {
    view: u.view ?? currentView,
    place: u.place ?? null,
    year: u.year,
    timeMode: u.timeMode,
    activeLayers: u.activeLayers,
  }
}

export function writeUrlState(
  state: Required<Omit<UrlState, 'place'>> & { place: Place | null },
): string {
  const params = new URLSearchParams()
  const { view, place } = state
  params.set('v', `${view.lat.toFixed(4)},${view.lon.toFixed(4)},${view.zoom.toFixed(2)}`)
  if (place) params.set('p', `${place.lat.toFixed(5)},${place.lon.toFixed(5)}`)
  // 6 decimals ≈ 30 s, so a shared sky or day/night view keeps its time of day.
  params.set('t', state.year.toFixed(Math.abs(state.year) < 10_000 ? 6 : 0))
  params.set('m', state.timeMode === 'geologic' ? 'g' : 'h')
  // Written even when empty: a missing `l` means "the default layers".
  params.set('l', state.activeLayers.join(','))
  return '#' + params.toString().replace(/%2C/g, ',')
}
