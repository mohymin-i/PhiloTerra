/**
 * Mirrors the shareable parts of app state into the URL hash so any view
 * (place, moment, layers) can be bookmarked or sent to someone.
 *
 *   #v=lat,lon,zoom&p=lat,lon&t=1492.5&m=h&l=graticule,wiki
 */
import type { TimeMode } from '../time/time'
import type { MapView, Place } from './store'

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

export function readUrlState(hash: string): UrlState {
  const params = new URLSearchParams(hash.replace(/^#/, ''))
  const state: UrlState = {}

  const v = numbers(params.get('v'), 3)
  if (v) state.view = { lat: v[0], lon: v[1], zoom: v[2] }

  const p = numbers(params.get('p'), 2)
  if (p) state.place = { lat: p[0], lon: p[1] }

  const t = Number(params.get('t'))
  if (params.has('t') && Number.isFinite(t)) state.year = t

  const m = params.get('m')
  if (m === 'h') state.timeMode = 'historical'
  if (m === 'g') state.timeMode = 'geologic'

  const l = params.get('l')
  if (l !== null) state.activeLayers = l.split(',').filter(Boolean)

  return state
}

export function writeUrlState(
  state: Required<Omit<UrlState, 'place'>> & { place: Place | null },
): string {
  const params = new URLSearchParams()
  const { view, place } = state
  params.set('v', `${view.lat.toFixed(4)},${view.lon.toFixed(4)},${view.zoom.toFixed(2)}`)
  if (place) params.set('p', `${place.lat.toFixed(5)},${place.lon.toFixed(5)}`)
  params.set('t', state.year.toFixed(Math.abs(state.year) < 10_000 ? 4 : 0))
  params.set('m', state.timeMode === 'geologic' ? 'g' : 'h')
  if (state.activeLayers.length) params.set('l', state.activeLayers.join(','))
  return '#' + params.toString().replace(/%2C/g, ',')
}
