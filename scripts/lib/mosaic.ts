/**
 * Geometry clean-up for scripts/build-borders-data.ts, after mapshaper has
 * resolved overlaps: hair-thin slivers out, then each polity's label point
 * and a tint no neighbour shares. Coordinates are GeoJSON [lon, lat].
 */
import type { Feature, FeatureCollection, MultiPolygon, Polygon, Position } from 'geojson'
import { colorIndex, TINT_COUNT } from '../../src/data/borderSnapshots.ts'
import { labelPoint, partArea, polygonParts } from '../../src/lib/polygons.ts'

type Ring = Position[]

export interface PolityProps {
  NAME: string | null
  SUBJECTO?: string | null
  PARTOF?: string | null
  BORDERPRECISION?: number | null
  /** Tint index (0–7) that no neighbour shares. */
  COLOR?: number
  /** Where the name goes: the pole of inaccessibility of the largest piece. */
  LABEL_X?: number
  LABEL_Y?: number
  /** Size of the largest piece (square degrees at its latitude), to rank labels. */
  AREA?: number
}

export type Polities = FeatureCollection<Polygon | MultiPolygon, PolityProps>

const RAD = Math.PI / 180
const KM_PER_DEGREE = 111.32

/** Necks narrower than this are cut, so a thin corridor between two blobs stands alone. */
export const NECK_KM = 1
/** A piece is a sliver when it is both this un-round (4πA/P²; a circle is 1)… */
export const SLIVER_COMPACTNESS = 0.05
/** …and this narrow on average (2A/P), so small round islands stay. */
export const SLIVER_WIDTH_KM = 3

const km = (a: Position, b: Position) =>
  Math.hypot((a[0] - b[0]) * Math.cos(((a[1] + b[1]) / 2) * RAD), a[1] - b[1]) * KM_PER_DEGREE

/** Twice the signed area of a closed ring, in square degrees (its sign gives the winding). */
function doubleArea(ring: Ring): number {
  let s = 0
  for (let k = 0; k + 1 < ring.length; k++) {
    s += (ring[k][0] - ring[k + 1][0]) * (ring[k][1] + ring[k + 1][1])
  }
  return s
}

/** A long, hair-thin piece: what is left where two neighbours' outlines nearly coincided. */
export function isSliver(ring: Ring): boolean {
  let perimeter = 0
  let lat = 0
  for (let k = 1; k < ring.length; k++) {
    perimeter += km(ring[k - 1], ring[k])
    lat += ring[k][1]
  }
  if (!(perimeter > 0)) return true
  const scale = Math.cos((lat / (ring.length - 1)) * RAD) * KM_PER_DEGREE ** 2
  const area = (Math.abs(doubleArea(ring)) / 2) * scale
  const compactness = (4 * Math.PI * area) / perimeter ** 2
  return compactness < SLIVER_COMPACTNESS && (2 * area) / perimeter < SLIVER_WIDTH_KM
}

/**
 * A closed outer ring cut into pieces at every neck narrower than NECK_KM:
 * two points of the outline that are close together but far apart along it,
 * with land on both sides of the cut (an inlet would close the other way).
 */
export function cutAtNecks(ring: Ring, depth = 0): Ring[] {
  const n = ring.length - 1
  if (n < 8 || depth > 40) return [ring]
  // Prefix sums of the area terms and of the distance along the outline.
  const areaTo = [0]
  const along = [0]
  for (let k = 0; k < n; k++) {
    areaTo.push(areaTo[k] + (ring[k][0] - ring[k + 1][0]) * (ring[k][1] + ring[k + 1][1]))
    along.push(along[k] + km(ring[k], ring[k + 1]))
  }
  const sign = Math.sign(areaTo[n])
  // Points bucketed in cells about NECK_KM across, to find close pairs quickly.
  const maxLat = Math.max(...ring.map((p) => Math.abs(p[1])))
  const cellY = NECK_KM / KM_PER_DEGREE
  const cellX = cellY / Math.max(Math.cos(maxLat * RAD), 0.01)
  const cells = new Map<string, number[]>()
  const cellOf = (p: Position, dx = 0, dy = 0) =>
    `${Math.floor(p[0] / cellX) + dx},${Math.floor(p[1] / cellY) + dy}`
  for (let k = 0; k < n; k++) {
    const key = cellOf(ring[k])
    const list = cells.get(key)
    if (list) list.push(k)
    else cells.set(key, [k])
  }

  let best: { d: number; i: number; j: number } | null = null
  for (let i = 0; i < n; i++) {
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (const j of cells.get(cellOf(ring[i], dx, dy)) ?? []) {
          if (j <= i) continue
          const d = km(ring[i], ring[j])
          const path = Math.min(along[j] - along[i], along[n] - (along[j] - along[i]))
          // Close only because they are neighbours along the outline: not a neck.
          if (d >= NECK_KM || path < 20 * Math.max(d, 0.2)) continue
          const close = (ring[j][0] - ring[i][0]) * (ring[j][1] + ring[i][1])
          const a = areaTo[j] - areaTo[i] + close
          const b = areaTo[n] - a
          if (Math.sign(a) !== sign || Math.sign(b) !== sign) continue
          if (!best || d < best.d) best = { d, i, j }
        }
      }
    }
  }
  if (!best) return [ring]
  const { i, j } = best
  const a = [...ring.slice(i, j + 1), ring[i]]
  const b = [...ring.slice(j, n), ...ring.slice(0, i + 1), ring[j]]
  return [...cutAtNecks(a, depth + 1), ...cutAtNecks(b, depth + 1)]
}

function inRing([x, y]: Position, ring: Ring): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]
    const [xj, yj] = ring[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

/**
 * The polities without their slivers (cut off at necks first, so a thin
 * corridor joining two blobs goes too). The cracks left behind are for
 * mapshaper's -clean to fill from the neighbours. `lost` names polities that
 * were nothing but slivers.
 */
export function dropSlivers(polities: Polities): {
  polities: Polities
  dropped: number
  lost: string[]
} {
  let dropped = 0
  const lost: string[] = []
  const features = polities.features.flatMap((f): Feature<MultiPolygon, PolityProps>[] => {
    if (!f.geometry) return []
    const kept: Ring[][] = []
    for (const [outer, ...holes] of polygonParts(f.geometry)) {
      for (const piece of cutAtNecks(outer)) {
        if (isSliver(piece)) {
          dropped++
          continue
        }
        kept.push([piece, ...holes.filter((h) => inRing(h[0], piece))])
      }
    }
    if (!kept.length) {
      if (f.properties.NAME) lost.push(f.properties.NAME)
      return []
    }
    return [{ ...f, geometry: { type: 'MultiPolygon', coordinates: kept } }]
  })
  return { polities: { ...polities, features }, dropped, lost }
}

const round = (v: number, digits: number) => Number(v.toFixed(digits))

/**
 * Adds each named polity's label point and size, and a tint: its usual one
 * (colorIndex) unless a neighbour already has it. Bigger polities choose
 * first, so they keep the same colour from one year to the next.
 */
export function annotate(polities: Polities): void {
  const named = polities.features.filter((f) => f.properties.NAME && f.geometry)
  for (const f of named) {
    const largest = polygonParts(f.geometry)
      .map((rings) => ({ rings, area: partArea(rings) }))
      .reduce((a, b) => (b.area > a.area ? b : a))
    const [x, y] = labelPoint(largest.rings)
    f.properties.LABEL_X = round(x, 4)
    f.properties.LABEL_Y = round(y, 4)
    f.properties.AREA = round(largest.area, 3)
  }

  // Neighbours share outline points exactly once mapshaper has cleaned the mosaic.
  const atPoint = new Map<string, Set<number>>()
  named.forEach((f, i) => {
    for (const rings of polygonParts(f.geometry)) {
      for (const ring of rings) {
        for (const [px, py] of ring) {
          const key = `${px},${py}`
          const set = atPoint.get(key)
          if (set) set.add(i)
          else atPoint.set(key, new Set([i]))
        }
      }
    }
  })
  const neighbours = named.map(() => new Set<number>())
  for (const set of atPoint.values()) {
    if (set.size < 2) continue
    for (const a of set) for (const b of set) if (a !== b) neighbours[a].add(b)
  }

  const order = named
    .map((_, i) => i)
    .sort((a, b) => named[b].properties.AREA! - named[a].properties.AREA!)
  const tint: (number | undefined)[] = []
  for (const i of order) {
    const usual = colorIndex(named[i].properties.NAME!)
    const taken = new Map<number, number>()
    for (const n of neighbours[i]) {
      const t = tint[n]
      if (t !== undefined) taken.set(t, (taken.get(t) ?? 0) + 1)
    }
    let chosen: number | undefined
    for (let k = 0; k < TINT_COUNT && chosen === undefined; k++) {
      const c = (usual + k) % TINT_COUNT
      if (!taken.has(c)) chosen = c
    }
    // Every tint taken (8+ neighbours): the one fewest neighbours wear.
    chosen ??= [...taken].sort((a, b) => a[1] - b[1])[0][0]
    tint[i] = chosen
    named[i].properties.COLOR = chosen
  }
}
