/**
 * Mirrors the shareable parts of app state into the URL hash so any view
 * (place, moment, layers) can be bookmarked or sent to someone.
 *
 *   #v=lat,lon,zoom&p=lat,lon&t=1492.5&l=graticule,wiki
 */
import { wrapLongitude, type LatLon } from '../lib/geo'
import { DEEP_TIME_MIN_YEAR, YEAR_LIMIT } from '../time/time'
import type { MapView, Place, Target } from './store'

/**
 * The view a link without one opens on. The map fits the whole Earth to the
 * screen instead of using this zoom (src/map/freeArea.ts), and while the view
 * is still this object the link leaves it out, so that it fits the screen it
 * is opened on too.
 */
export const DEFAULT_VIEW: MapView = { lat: 20, lon: 0, zoom: 1.5 }

export interface UrlState {
  view?: MapView
  place?: Place
  year?: number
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

  // A moment before the oldest deep-time map keeps the current one.
  const t = numbers(params.get('t'), 1)?.[0]
  if (t !== undefined && t >= DEEP_TIME_MIN_YEAR && t < YEAR_LIMIT) state.year = t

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
    activeLayers: u.activeLayers,
  }
}

export function writeUrlState(
  state: Required<Omit<UrlState, 'place'>> & { place: Place | null },
): string {
  const params = new URLSearchParams()
  const { view, place } = state
  if (view !== DEFAULT_VIEW) {
    params.set('v', `${view.lat.toFixed(4)},${view.lon.toFixed(4)},${view.zoom.toFixed(2)}`)
  }
  if (place) params.set('p', `${place.lat.toFixed(5)},${place.lon.toFixed(5)}`)
  // 6 decimals ≈ 30 s, so a shared sky or day/night view keeps its time of day.
  params.set('t', state.year.toFixed(Math.abs(state.year) < 10_000 ? 6 : 0))
  // Written even when empty: a missing `l` means "the default layers".
  params.set('l', state.activeLayers.join(','))
  return '#' + params.toString().replace(/%2C/g, ',')
}
