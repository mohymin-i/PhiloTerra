/**
 * Where to write an area's name: along a curve down its length when it is
 * long and narrow (a mountain range, a peninsula), as cartographers letter
 * the Andes, or at one point inside it when it is not. The curve follows
 * the area's main axis (the principal axis of points spread evenly over
 * it), bent by a parabola fitted to them, so an arc such as the Himalayas
 * gets a curved name. Where the parabola leaves the area (the Andes bend
 * twice), the curve runs down the area's middle slice by slice instead;
 * where that leaves it too (an L-shaped plain, a hole), the name goes at a point.
 */
import type { Position } from 'geojson'
import { inPart, labelPoint } from '../../src/lib/polygons.ts'

/** Areas at least this many times longer than wide get a curve. */
export const ELONGATION = 2.2
/** Points sampled across the area's bounding box, each way. */
const SAMPLES = 40
/** Vertices of the curve. */
const VERTICES = 9

export type LabelGeometry =
  { type: 'LineString'; coordinates: Position[] } | { type: 'Point'; coordinates: Position }

/**
 * The label for one part of an area (outer ring first, then holes), in
 * degrees. Parts too near a pole, or across the antimeridian, get a point.
 */
export function labelGeometry(rings: Position[][]): LabelGeometry {
  const point = { type: 'Point' as const, coordinates: round(labelPoint(rings)) }
  const outer = rings[0]
  let [west, south, east, north] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const [lon, lat] of outer) {
    west = Math.min(west, lon)
    east = Math.max(east, lon)
    south = Math.min(south, lat)
    north = Math.max(north, lat)
  }
  if (east - west > 180 || north > 70 || south < -70) return point

  // A local equal-distance projection: degrees of latitude, and longitude shrunk by cos(latitude).
  const lon0 = (west + east) / 2
  const lat0 = (south + north) / 2
  const k = Math.cos((lat0 * Math.PI) / 180)
  const xs: number[] = []
  const ys: number[] = []
  for (let i = 0; i < SAMPLES; i++) {
    for (let j = 0; j < SAMPLES; j++) {
      const lon = west + ((i + 0.5) / SAMPLES) * (east - west)
      const lat = south + ((j + 0.5) / SAMPLES) * (north - south)
      if (!inPart(lon, lat, rings)) continue
      xs.push((lon - lon0) * k)
      ys.push(lat - lat0)
    }
  }
  if (xs.length < 12) return point

  const n = xs.length
  const mx = xs.reduce((a, b) => a + b) / n
  const my = ys.reduce((a, b) => a + b) / n
  let sxx = 0
  let syy = 0
  let sxy = 0
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - mx
    const dy = ys[i] - my
    sxx += dx * dx
    syy += dy * dy
    sxy += dx * dy
  }
  // Eigenvalues and the main axis of the 2×2 covariance.
  const mean = (sxx + syy) / 2
  const spread = Math.hypot((sxx - syy) / 2, sxy)
  const major = mean + spread
  const minor = mean - spread
  if (minor <= 0 || Math.sqrt(major / minor) < ELONGATION) return point
  const angle = Math.atan2(2 * sxy, sxx - syy) / 2
  const c = Math.cos(angle)
  const s = Math.sin(angle)

  // Along (u) and across (v) the axis; fit v = a u² + b u + d by least squares.
  const u = xs.map((x, i) => (x - mx) * c + (ys[i] - my) * s)
  const v = xs.map((x, i) => -(x - mx) * s + (ys[i] - my) * c)
  const [a, b, d] = fitParabola(u, v)
  // From the 8th to the 92nd percentile along the axis, so stray lobes don't stretch it.
  const sorted = [...u].sort((p, q) => p - q)
  const from = sorted[Math.floor(n * 0.08)]
  const to = sorted[Math.floor(n * 0.92)]
  const along = Array.from(
    { length: VERTICES },
    (_, i) => from + ((to - from) * i) / (VERTICES - 1),
  )

  const toLonLat = (uu: number, vv: number): Position => [
    lon0 + (mx + uu * c - vv * s) / k,
    lat0 + my + uu * s + vv * c,
  ]
  const inside = (line: Position[]) => line.every(([lon, lat]) => inPart(lon, lat, rings))
  const parabola = along.map((uu) => toLonLat(uu, a * uu * uu + b * uu + d))
  if (inside(parabola)) return lineString(parabola)
  const middle = middleLine(u, v, along)
  if (middle) {
    const line = middle.map((vv, i) => toLonLat(along[i], vv))
    if (inside(line)) return lineString(line)
  }
  return point
}

/**
 * The middle of the area across its axis at each point along it: the median
 * offset of the samples in each slice, smoothed once so the name bends
 * gently. Null if a slice is empty (the area breaks along its length).
 */
function middleLine(u: number[], v: number[], along: number[]): number[] | null {
  const half = (along[1] - along[0]) / 2
  const raw: number[] = []
  for (const at of along) {
    const slice = v.filter((_, i) => Math.abs(u[i] - at) <= half).sort((p, q) => p - q)
    if (slice.length === 0) return null
    raw.push(slice[Math.floor(slice.length / 2)])
  }
  return raw.map((vv, i) =>
    i === 0 || i === raw.length - 1 ? vv : (raw[i - 1] + 2 * vv + raw[i + 1]) / 4,
  )
}

/** West to east, so the name reads left to right. */
function lineString(line: Position[]): LabelGeometry {
  const coordinates = line.map(round)
  if (coordinates[0][0] > coordinates[coordinates.length - 1][0]) coordinates.reverse()
  return { type: 'LineString', coordinates }
}

/** Least-squares a, b, d for v = a u² + b u + d. */
function fitParabola(u: number[], v: number[]): [number, number, number] {
  // Normal equations: sums of u⁰…u⁴ and of v·u⁰…u².
  const S = [0, 0, 0, 0, 0]
  const T = [0, 0, 0]
  for (let i = 0; i < u.length; i++) {
    let p = 1
    for (let e = 0; e <= 4; e++) {
      S[e] += p
      if (e <= 2) T[e] += v[i] * p
      p *= u[i]
    }
  }
  const m = [
    [S[4], S[3], S[2], T[2]],
    [S[3], S[2], S[1], T[1]],
    [S[2], S[1], S[0], T[0]],
  ]
  for (let col = 0; col < 3; col++) {
    let pivot = col
    for (let r = col + 1; r < 3; r++) if (Math.abs(m[r][col]) > Math.abs(m[pivot][col])) pivot = r
    ;[m[col], m[pivot]] = [m[pivot], m[col]]
    if (Math.abs(m[col][col]) < 1e-12) return [0, 0, 0]
    for (let r = 0; r < 3; r++) {
      if (r === col) continue
      const f = m[r][col] / m[col][col]
      for (let k = col; k < 4; k++) m[r][k] -= f * m[col][k]
    }
  }
  return [m[0][3] / m[0][0], m[1][3] / m[1][1], m[2][3] / m[2][2]]
}

/** To 0.01° (~1 km), far finer than a label needs. */
function round([lon, lat]: Position): Position {
  return [Math.round(lon * 100) / 100, Math.round(lat * 100) / 100]
}
