import { wrapLongitude } from '../lib/geo'
import type { MapView } from '../state/store'

/**
 * Longest a flight to a new place takes. At MapLibre's own pace a flight
 * between continents takes 5–8 s, all of it before the place's map can load.
 */
export const MAX_FLIGHT_MS = 2500

// MapLibre's flyTo defaults.
const CURVE = 1.42
const SPEED = 1.2
const TILE_SIZE = 512

/** Web Mercator world coordinates (0–1) of a point. */
function mercator(lat: number, lon: number): [number, number] {
  const y = Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360))
  return [(lon + 180) / 360, 0.5 - y / (2 * Math.PI)]
}

/**
 * How long MapLibre's flyTo would take between two views on a viewport whose
 * longer side is `viewportPx` (its van Wijk & Nuij path, as in Camera.flyTo),
 * in milliseconds.
 */
export function naturalFlightMs(from: MapView, to: MapView, viewportPx: number): number {
  const worldPx = TILE_SIZE * 2 ** from.zoom
  const [x0, y0] = mercator(from.lat, from.lon)
  // The shorter way round, as MapLibre flies.
  const [x1, y1] = mercator(to.lat, from.lon + wrapLongitude(to.lon - from.lon))
  const u1 = Math.hypot(x1 - x0, y1 - y0) * worldPx
  const w0 = viewportPx
  const w1 = w0 / 2 ** (to.zoom - from.zoom)
  const rho2 = CURVE * CURVE
  const r = (i: 0 | 1) => {
    const b =
      (w1 * w1 - w0 * w0 + (i ? -1 : 1) * rho2 * rho2 * u1 * u1) / (2 * (i ? w1 : w0) * rho2 * u1)
    return Math.log(Math.sqrt(b * b + 1) - b)
  }
  let path = (r(1) - r(0)) / CURVE
  if (u1 < 1e-6 || !Number.isFinite(path)) path = Math.abs(Math.log(w1 / w0)) / CURVE
  return (1000 * path) / SPEED
}

/** A flight's duration: MapLibre's own for short hops, at most MAX_FLIGHT_MS for long ones. */
export function flightMs(from: MapView, to: MapView, viewportPx: number): number {
  return Math.min(MAX_FLIGHT_MS, naturalFlightMs(from, to, viewportPx))
}
