/**
 * Map overlays for a moment of a world's history, as GeoJSON: the plate
 * boundaries (by type), arrows for how the plates are moving, and the
 * hotspots. Built in the worker for each frame.
 */
import type { Feature, FeatureCollection, LineString, MultiLineString, Point } from 'geojson'
import { icosphere, nearestCell, vectorToLatLon, type Grid } from './grid'
import type { Frame } from './history'
import { BOUNDARY, plateVelocity } from './tectonics'

export interface WorldVectors {
  boundaries: FeatureCollection<MultiLineString, { kind: BoundaryKind }>
  motion: FeatureCollection<LineString, { speed: number }>
  hotspots: FeatureCollection<Point>
}

export type BoundaryKind = 'convergent' | 'divergent' | 'transform'
const KINDS: Record<number, BoundaryKind> = {
  [BOUNDARY.convergent]: 'convergent',
  [BOUNDARY.divergent]: 'divergent',
  [BOUNDARY.transform]: 'transform',
}

type Lonlat = [number, number]

/** A direction (any length: sums and midpoints of unit vectors) as longitude and latitude. */
const toLonLat = (x: number, y: number, z: number): Lonlat => {
  const l = Math.hypot(x, y, z) || 1
  const { lat, lon } = vectorToLatLon(x / l, y / l, z / l)
  return [lon, lat]
}

/** A segment, with its second end's longitude unwrapped so it never spans the globe the long way. */
function segment(a: Lonlat, b: Lonlat): Lonlat[] {
  let lon = b[0]
  if (lon - a[0] > 180) lon -= 360
  else if (a[0] - lon > 180) lon += 360
  return [a, [lon, b[1]]]
}

const mid = (xyz: Float64Array, a: number, b: number) =>
  toLonLat(
    (xyz[3 * a] + xyz[3 * b]) / 2,
    (xyz[3 * a + 1] + xyz[3 * b + 1]) / 2,
    (xyz[3 * a + 2] + xyz[3 * b + 2]) / 2,
  )

/**
 * The lines between plates: through each triangle whose corners lie on
 * different plates, joining the middles of the edges that cross a boundary
 * (via the triangle's centre where three plates meet).
 */
function boundaryLines(grid: Grid, frame: Frame): WorldVectors['boundaries'] {
  const { xyz, triangles } = grid
  const lines: Record<BoundaryKind, Lonlat[][]> = { convergent: [], divergent: [], transform: [] }
  // The kind of a crossing edge: the more telling of its two ends.
  const kindOf = (a: number, b: number): BoundaryKind | undefined => {
    const ka = frame.boundary[a]
    const kb = frame.boundary[b]
    const order = [BOUNDARY.convergent, BOUNDARY.divergent, BOUNDARY.transform]
    for (const k of order) if (ka === k || kb === k) return KINDS[k]
    return undefined
  }
  for (let t = 0; t < triangles.length; t += 3) {
    const v = [triangles[t], triangles[t + 1], triangles[t + 2]]
    const p = v.map((c) => frame.plate[c])
    if (p[0] === p[1] && p[1] === p[2]) continue
    const crossing: [number, number][] = []
    for (let i = 0; i < 3; i++) {
      const a = v[i]
      const b = v[(i + 1) % 3]
      if (frame.plate[a] !== frame.plate[b]) crossing.push([a, b])
    }
    if (crossing.length === 2) {
      const kind = kindOf(...crossing[0]) ?? kindOf(...crossing[1])
      if (kind) lines[kind].push(segment(mid(xyz, ...crossing[0]), mid(xyz, ...crossing[1])))
    } else {
      const centre = toLonLat(
        xyz[3 * v[0]] + xyz[3 * v[1]] + xyz[3 * v[2]],
        xyz[3 * v[0] + 1] + xyz[3 * v[1] + 1] + xyz[3 * v[2] + 1],
        xyz[3 * v[0] + 2] + xyz[3 * v[1] + 2] + xyz[3 * v[2] + 2],
      )
      for (const edge of crossing) {
        const kind = kindOf(...edge)
        if (kind) lines[kind].push(segment(mid(xyz, ...edge), centre))
      }
    }
  }
  return {
    type: 'FeatureCollection',
    features: (Object.keys(lines) as BoundaryKind[]).map((kind) => ({
      type: 'Feature',
      properties: { kind },
      geometry: { type: 'MultiLineString', coordinates: lines[kind] },
    })),
  }
}

/** Where arrows start: the 162 corners of a coarse icosphere, spread evenly. */
let arrowPoints: Grid | null = null

/** How far ahead each arrow reaches, million years. */
export const ARROW_MYR = 20

/**
 * An arrow at each of a few evenly spread points: from the point to where
 * its plate carries it in ARROW_MYR, with a short head.
 */
function motionArrows(grid: Grid, frame: Frame, radiusKm: number): WorldVectors['motion'] {
  arrowPoints ??= icosphere(2)
  const { xyz } = arrowPoints
  const features: Feature<LineString, { speed: number }>[] = []
  for (let i = 0; i < arrowPoints.count; i++) {
    const x = xyz[3 * i]
    const y = xyz[3 * i + 1]
    const z = xyz[3 * i + 2]
    const cell = nearestCell(grid, x, y, z)
    const [vx, vy, vz] = plateVelocity(frame.plates[frame.plate[cell]], x, y, z, radiusKm)
    const speed = Math.hypot(vx, vy, vz)
    if (speed < 2) continue
    // Ahead along the surface (velocity km/Myr × time ÷ radius = angle).
    const k = ARROW_MYR / radiusKm
    const head = [x + vx * k, y + vy * k, z + vz * k]
    const hl = Math.hypot(head[0], head[1], head[2])
    const tip = toLonLat(head[0] / hl, head[1] / hl, head[2] / hl)
    const tail = toLonLat(x, y, z)
    // Two barbs, a quarter of the shaft long, at ±25° to it.
    const back = [-vx / speed, -vy / speed, -vz / speed]
    const side = [y * back[2] - z * back[1], z * back[0] - x * back[2], x * back[1] - y * back[0]]
    const barbLen = (speed * k) / 4
    const barb = (sign: number) => {
      const b = [
        head[0] / hl + barbLen * (Math.cos(0.44) * back[0] + sign * Math.sin(0.44) * side[0]),
        head[1] / hl + barbLen * (Math.cos(0.44) * back[1] + sign * Math.sin(0.44) * side[1]),
        head[2] / hl + barbLen * (Math.cos(0.44) * back[2] + sign * Math.sin(0.44) * side[2]),
      ]
      const l = Math.hypot(b[0], b[1], b[2])
      return toLonLat(b[0] / l, b[1] / l, b[2] / l)
    }
    const shaft = segment(tail, tip)
    const unwrapped = shaft[1]
    features.push({
      type: 'Feature',
      // cm a year, for styling.
      properties: { speed: speed / 10 },
      geometry: {
        type: 'LineString',
        coordinates: [
          tail,
          unwrapped,
          segment(unwrapped, barb(1))[1],
          unwrapped,
          segment(unwrapped, barb(-1))[1],
        ],
      },
    })
  }
  return { type: 'FeatureCollection', features }
}

export function worldVectors(grid: Grid, frame: Frame, radiusKm: number): WorldVectors {
  return {
    boundaries: boundaryLines(grid, frame),
    motion: motionArrows(grid, frame, radiusKm),
    hotspots: {
      type: 'FeatureCollection',
      features: frame.hotspots.map((h) => ({
        type: 'Feature',
        properties: {},
        geometry: {
          type: 'Point',
          coordinates: toLonLat(grid.xyz[3 * h], grid.xyz[3 * h + 1], grid.xyz[3 * h + 2]),
        },
      })),
    },
  }
}
