/**
 * The view that shows a step's whole map in the part of the screen the card
 * leaves free, whatever its shape. Worked out on the globe as MapLibre draws
 * it (see src/map/freeArea.ts): a ball seen from straight above the view's
 * centre, which sits in the middle of the free part.
 */
import { clamp } from '../lib/math'
import { ballRadius, cameraDistance } from '../map/freeArea'
import type { MapView } from '../state/store'
import type { Bounds } from './types'

const RAD = Math.PI / 180
/** Room left around the bounds, as a share of the free part. */
const MARGIN = 0.06
const ZOOMS = [0, 9] as const

/** Points along the edges of the bounds, which bulge on a globe. */
function outline([west, south, east, north]: Bounds): [number, number][] {
  return [0, 0.25, 0.5, 0.75, 1].flatMap((t): [number, number][] => {
    const [lon, lat] = [west + (east - west) * t, south + (north - south) * t]
    return [
      [lon, south],
      [lon, north],
      [west, lat],
      [east, lat],
    ]
  })
}

/** Where a view puts points, in px right of and below its centre. */
export function onScreen(
  points: readonly (readonly [number, number])[],
  view: MapView,
  mapHeight: number,
  fov: number,
): [number, number][] {
  const camera = cameraDistance(mapHeight, fov)
  const ball = ballRadius(view.zoom, view.lat)
  const [sin0, cos0] = [Math.sin(view.lat * RAD), Math.cos(view.lat * RAD)]
  return points.map(([lon, lat]) => {
    const [sin, cos] = [Math.sin(lat * RAD), Math.cos(lat * RAD)]
    const turn = (lon - view.lon) * RAD
    const depth = ball * (1 - (sin0 * sin + cos0 * cos * Math.cos(turn)))
    const scale = camera / (camera + depth)
    return [
      ball * cos * Math.sin(turn) * scale,
      -ball * (cos0 * sin - sin0 * cos * Math.cos(turn)) * scale,
    ]
  })
}

export function viewForBounds(
  bounds: Bounds,
  free: { width: number; height: number },
  mapHeight: number,
  fov: number,
): MapView {
  const points = outline(bounds)
  const [west, south, east, north] = bounds
  const lon = (west + east) / 2
  const room = [free.width, free.height].map((side) => Math.max(side, 1) * (1 - 2 * MARGIN))
  const extent = (view: MapView) => {
    const ys = onScreen(points, view, mapHeight, fov).map(([, y]) => y)
    const xs = onScreen(points, view, mapHeight, fov).map(([x]) => x)
    return { x: Math.max(...xs) - Math.min(...xs), top: Math.min(...ys), bottom: Math.max(...ys) }
  }
  /** The latitude that puts the bounds in the middle: north and south look different lengths. */
  const centred = (zoom: number) => {
    let [low, high] = [south, north]
    for (let i = 0; i < 30; i++) {
      const lat = (low + high) / 2
      const { top, bottom } = extent({ lat, lon, zoom })
      if (top + bottom < 0) low = lat
      else high = lat
    }
    return (low + high) / 2
  }
  let [low, high]: number[] = [...ZOOMS]
  for (let i = 0; i < 24; i++) {
    const zoom = (low + high) / 2
    const { x, top, bottom } = extent({ lat: centred(zoom), lon, zoom })
    if (x <= room[0] && bottom - top <= room[1]) low = zoom
    else high = zoom
  }
  const zoom = clamp(low, ...ZOOMS)
  return { lat: centred(zoom), lon, zoom }
}
