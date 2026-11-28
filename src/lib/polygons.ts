/**
 * Polygon helpers for drawing areas on the map: where to put one label, how
 * big a part is, and outlines without the seams where data splits polygons
 * at the antimeridian. Coordinates are GeoJSON [lon, lat] in degrees.
 */
import type { MultiPolygon, Polygon, Position } from 'geojson'

const RAD = Math.PI / 180

/** The parts of a Polygon or MultiPolygon, each as rings (outer ring first). */
export function polygonParts(g: Polygon | MultiPolygon): Position[][][] {
  return g.type === 'Polygon' ? [g.coordinates] : g.coordinates
}

/** [west, south, east, north] in degrees. */
export type Box = [number, number, number, number]

export function bbox(ring: Position[]): Box {
  let [minX, minY, maxX, maxY] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const [x, y] of ring) {
    if (x < minX) minX = x
    if (y < minY) minY = y
    if (x > maxX) maxX = x
    if (y > maxY) maxY = y
  }
  return [minX, minY, maxX, maxY]
}

/**
 * Approximate area of a part's outer ring in square degrees of latitude
 * (longitudes shrunk by cos(latitude)), for ranking parts, not for display.
 */
export function partArea(rings: Position[][]): number {
  const ring = rings[0]
  if (!ring || ring.length < 3) return 0
  let sum = 0
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    sum += (ring[j][0] - ring[i][0]) * (ring[j][1] + ring[i][1])
  }
  const [, minY, , maxY] = bbox(ring)
  return (Math.abs(sum) / 2) * Math.cos(((minY + maxY) / 2) * RAD)
}

function segmentDistSq(px: number, py: number, a: Position, b: Position): number {
  let [x, y] = a
  let dx = b[0] - x
  let dy = b[1] - y
  if (dx !== 0 || dy !== 0) {
    const t = ((px - x) * dx + (py - y) * dy) / (dx * dx + dy * dy)
    if (t > 1) [x, y] = b
    else if (t > 0) [x, y] = [x + dx * t, y + dy * t]
  }
  dx = px - x
  dy = py - y
  return dx * dx + dy * dy
}

/** Distance from a point to the polygon's edge: positive inside, negative outside. */
function signedDistance(x: number, y: number, rings: Position[][]): number {
  let inside = false
  let minSq = Infinity
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const a = ring[i]
      const b = ring[j]
      if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) {
        inside = !inside
      }
      minSq = Math.min(minSq, segmentDistSq(x, y, a, b))
    }
  }
  return (inside ? 1 : -1) * Math.sqrt(minSq)
}

interface Cell {
  x: number
  y: number
  /** Half the cell's size. */
  h: number
  /** Distance from the centre to the polygon edge. */
  d: number
  /** The best distance any point in the cell could have. */
  max: number
}

function cell(x: number, y: number, h: number, rings: Position[][]): Cell {
  const d = signedDistance(x, y, rings)
  return { x, y, h, d, max: d + h * Math.SQRT2 }
}

/** A max-heap of cells by `max`, so the most promising cell is searched first. */
class CellQueue {
  private items: Cell[] = []
  get size() {
    return this.items.length
  }
  push(c: Cell) {
    const a = this.items
    a.push(c)
    for (let i = a.length - 1; i > 0;) {
      const parent = (i - 1) >> 1
      if (a[parent].max >= a[i].max) break
      ;[a[parent], a[i]] = [a[i], a[parent]]
      i = parent
    }
  }
  pop(): Cell {
    const a = this.items
    const top = a[0]
    const last = a.pop()!
    if (a.length) {
      a[0] = last
      for (let i = 0; ;) {
        const [l, r] = [2 * i + 1, 2 * i + 2]
        let m = i
        if (l < a.length && a[l].max > a[m].max) m = l
        if (r < a.length && a[r].max > a[m].max) m = r
        if (m === i) break
        ;[a[m], a[i]] = [a[i], a[m]]
        i = m
      }
    }
    return top
  }
}

/**
 * Where to put a single label inside a polygon part: the point farthest from
 * its edges (the "pole of inaccessibility", found by the quadtree search of
 * Mapbox's polylabel). Unlike the centroid, it is always inside, even for a
 * crescent like the Ottoman Empire. Longitudes are scaled by cos(latitude)
 * so distances are roughly true on the ground.
 */
export function labelPoint(rings: Position[][]): Position {
  const [minX, minY, maxX, maxY] = bbox(rings[0])
  const k = Math.max(Math.cos(((minY + maxY) / 2) * RAD), 0.01)
  const scaled = rings.map((r) => r.map(([x, y]) => [x * k, y]))
  const [x0, x1] = [minX * k, maxX * k]
  const size = Math.min(x1 - x0, maxY - minY)
  if (!(size > 0)) return [minX, minY]
  // Stop refining once a cell can't beat the best point by more than 2% of the part's size.
  const precision = Math.max(x1 - x0, maxY - minY) / 50

  const queue = new CellQueue()
  for (let x = x0; x < x1; x += size) {
    for (let y = minY; y < maxY; y += size)
      queue.push(cell(x + size / 2, y + size / 2, size / 2, scaled))
  }
  let best = cell((x0 + x1) / 2, (minY + maxY) / 2, 0, scaled)
  while (queue.size) {
    const c = queue.pop()
    if (c.d > best.d) best = c
    if (c.max - best.d <= precision) continue
    const h = c.h / 2
    queue.push(cell(c.x - h, c.y - h, h, scaled))
    queue.push(cell(c.x + h, c.y - h, h, scaled))
    queue.push(cell(c.x - h, c.y + h, h, scaled))
    queue.push(cell(c.x + h, c.y + h, h, scaled))
  }
  return [best.x / k, best.y]
}

/** An edge along the ±180° meridian: where data splits a polygon, not a real border. */
const onAntimeridian = (a: Position, b: Position) => Math.abs(a[0]) === 180 && a[0] === b[0]

/** A polygon's rings as lines, broken where they run along the antimeridian. */
export function outlineLines(g: Polygon | MultiPolygon): Position[][] {
  const lines: Position[][] = []
  for (const part of polygonParts(g)) {
    for (const ring of part) {
      let line: Position[] = [ring[0]]
      for (let i = 1; i < ring.length; i++) {
        if (onAntimeridian(ring[i - 1], ring[i])) {
          if (line.length > 1) lines.push(line)
          line = [ring[i]]
        } else {
          line.push(ring[i])
        }
      }
      if (line.length > 1) lines.push(line)
    }
  }
  return lines
}

export const boxesOverlap = (a: Box, b: Box) =>
  a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3]

export const inBox = ([x, y]: Position, b: Box) => x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3]

/** One ring clipped to a box (Sutherland–Hodgman), closed; empty if nothing is left. */
function clipRing(ring: Position[], box: Box): Position[] {
  const edges: [(p: Position) => boolean, (a: Position, b: Position) => Position][] = [
    [(p) => p[0] >= box[0], (a, b) => atX(a, b, box[0])],
    [(p) => p[0] <= box[2], (a, b) => atX(a, b, box[2])],
    [(p) => p[1] >= box[1], (a, b) => atY(a, b, box[1])],
    [(p) => p[1] <= box[3], (a, b) => atY(a, b, box[3])],
  ]
  let out = ring.slice(0, -1) // the closing vertex repeats the first
  for (const [inside, cross] of edges) {
    const input = out
    out = []
    for (let i = 0; i < input.length; i++) {
      const cur = input[i]
      const prev = input[(i + input.length - 1) % input.length]
      if (inside(cur)) {
        if (!inside(prev)) out.push(cross(prev, cur))
        out.push(cur)
      } else if (inside(prev)) {
        out.push(cross(prev, cur))
      }
    }
    if (!out.length) return []
  }
  return out.length >= 3 ? [...out, out[0]] : []
}

const atX = (a: Position, b: Position, x: number): Position => [
  x,
  a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]),
]
const atY = (a: Position, b: Position, y: number): Position => [
  a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]),
  y,
]

/** A polygon part clipped to a box, or null if none of it is inside. */
export function clipPart(rings: Position[][], box: Box): Position[][] | null {
  const outer = clipRing(rings[0], box)
  if (!outer.length) return null
  const holes = rings
    .slice(1)
    .map((r) => clipRing(r, box))
    .filter((r) => r.length)
  return [outer, ...holes]
}

/**
 * The boxes covering some points (longitudes in −180…180): one box, or two
 * when they straddle the antimeridian (one each side). Null when they span
 * half the globe or more.
 */
export function boxesAround(points: Position[]): Box[] | null {
  const lats = points.map((p) => p[1])
  const [s, n] = [Math.min(...lats), Math.max(...lats)]
  const lons = points.map((p) => p[0])
  if (Math.max(...lons) - Math.min(...lons) < 180) {
    return [[Math.min(...lons), s, Math.max(...lons), n]]
  }
  // Across the antimeridian: measure eastwards from the western edge.
  const east = lons.map((x) => (x < 0 ? x + 360 : x))
  const [w, e] = [Math.min(...east), Math.max(...east)]
  if (e - w >= 180) return null
  return [
    [w, s, 180, n],
    [-180, s, e - 360, n],
  ]
}
