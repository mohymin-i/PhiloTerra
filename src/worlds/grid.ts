/**
 * The sphere every world is built on: a subdivided icosahedron. Its vertices
 * are the cells (all hexagons but 12 pentagons, nearly equal in area), its
 * triangles interpolate between them. Level 6 has 40,962 cells, about 1°
 * (110 km on an Earth-sized planet) apart.
 */

export interface Grid {
  level: number
  count: number
  /** Unit vectors, x y z per cell. */
  xyz: Float64Array
  /** Cell i's neighbours are neighbors[offsets[i]] … neighbors[offsets[i + 1] - 1]. */
  offsets: Uint32Array
  neighbors: Uint32Array
  /** Triangles, three cells each, counter-clockwise seen from outside. */
  triangles: Uint32Array
  /** Triangles touching cell i: cellTriangles[triangleOffsets[i]] … */
  triangleOffsets: Uint32Array
  cellTriangles: Uint32Array
  /** Mean angle between neighbouring cells, radians. */
  spacing: number
}

const T = (1 + Math.sqrt(5)) / 2
const BASE_VERTICES = [
  [-1, T, 0],
  [1, T, 0],
  [-1, -T, 0],
  [1, -T, 0],
  [0, -1, T],
  [0, 1, T],
  [0, -1, -T],
  [0, 1, -T],
  [T, 0, -1],
  [T, 0, 1],
  [-T, 0, -1],
  [-T, 0, 1],
]
const BASE_FACES = [
  [0, 11, 5],
  [0, 5, 1],
  [0, 1, 7],
  [0, 7, 10],
  [0, 10, 11],
  [1, 5, 9],
  [5, 11, 4],
  [11, 10, 2],
  [10, 7, 6],
  [7, 1, 8],
  [3, 9, 4],
  [3, 4, 2],
  [3, 2, 6],
  [3, 6, 8],
  [3, 8, 9],
  [4, 9, 5],
  [2, 4, 11],
  [6, 2, 10],
  [8, 6, 7],
  [9, 8, 1],
]
/** The 12 original vertices keep indices 0–11 through every subdivision. */
const BASE_COUNT = 12

/** The worlds' grid: 40,962 cells, about 1° apart. */
export const GRID_LEVEL = 6

/** Lists per cell, packed into offset + value arrays. */
function pack(lists: number[][]): { offsets: Uint32Array; values: Uint32Array } {
  const offsets = new Uint32Array(lists.length + 1)
  for (let i = 0; i < lists.length; i++) offsets[i + 1] = offsets[i] + lists[i].length
  const values = new Uint32Array(offsets[lists.length])
  lists.forEach((list, i) => values.set(list, offsets[i]))
  return { offsets, values }
}

export function icosphere(level: number): Grid {
  const coords: number[] = []
  const addVertex = (x: number, y: number, z: number) => {
    const l = Math.hypot(x, y, z)
    coords.push(x / l, y / l, z / l)
    return coords.length / 3 - 1
  }
  for (const [x, y, z] of BASE_VERTICES) addVertex(x, y, z)

  let faces = BASE_FACES.map((f) => [...f])
  for (let l = 0; l < level; l++) {
    const midpoints = new Map<number, number>()
    const midpoint = (a: number, b: number) => {
      const key = a < b ? a * 4194304 + b : b * 4194304 + a
      let m = midpoints.get(key)
      if (m === undefined) {
        m = addVertex(
          coords[3 * a] + coords[3 * b],
          coords[3 * a + 1] + coords[3 * b + 1],
          coords[3 * a + 2] + coords[3 * b + 2],
        )
        midpoints.set(key, m)
      }
      return m
    }
    const next: number[][] = []
    for (const [a, b, c] of faces) {
      const ab = midpoint(a, b)
      const bc = midpoint(b, c)
      const ca = midpoint(c, a)
      next.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca])
    }
    faces = next
  }

  const count = coords.length / 3
  const adjacent: number[][] = Array.from({ length: count }, () => [])
  const touching: number[][] = Array.from({ length: count }, () => [])
  const link = (a: number, b: number) => {
    if (!adjacent[a].includes(b)) adjacent[a].push(b)
  }
  faces.forEach(([a, b, c], f) => {
    link(a, b)
    link(b, a)
    link(b, c)
    link(c, b)
    link(c, a)
    link(a, c)
    touching[a].push(f)
    touching[b].push(f)
    touching[c].push(f)
  })

  const xyz = Float64Array.from(coords)
  const { offsets, values: neighbors } = pack(adjacent)
  const { offsets: triangleOffsets, values: cellTriangles } = pack(touching)

  let angles = 0
  for (let i = 0; i < count; i++) {
    for (let k = offsets[i]; k < offsets[i + 1]; k++) angles += Math.acos(dot(xyz, i, neighbors[k]))
  }

  return {
    level,
    count,
    xyz,
    offsets,
    neighbors,
    triangles: Uint32Array.from(faces.flat()),
    triangleOffsets,
    cellTriangles,
    spacing: angles / neighbors.length,
  }
}

const dot = (xyz: Float64Array, a: number, b: number) =>
  xyz[3 * a] * xyz[3 * b] + xyz[3 * a + 1] * xyz[3 * b + 1] + xyz[3 * a + 2] * xyz[3 * b + 2]

export function latLonToVector(lat: number, lon: number): [number, number, number] {
  const phi = (lat * Math.PI) / 180
  const lambda = (lon * Math.PI) / 180
  return [Math.cos(phi) * Math.cos(lambda), Math.cos(phi) * Math.sin(lambda), Math.sin(phi)]
}

export function vectorToLatLon(x: number, y: number, z: number): { lat: number; lon: number } {
  return {
    lat: (Math.asin(Math.max(-1, Math.min(1, z))) * 180) / Math.PI,
    lon: (Math.atan2(y, x) * 180) / Math.PI,
  }
}

/** A cell's position as latitude and longitude. */
export function cellLatLon(grid: Grid, cell: number): { lat: number; lon: number } {
  return vectorToLatLon(grid.xyz[3 * cell], grid.xyz[3 * cell + 1], grid.xyz[3 * cell + 2])
}

/**
 * The cell nearest a point, by walking to whichever neighbour is closer
 * until none is. On a Delaunay triangulation (which the icosphere is) that
 * walk ends at the true nearest cell. `start` (e.g. the previous pixel's
 * answer) makes neighbouring lookups a step or two; without it the walk
 * starts from the nearest of the 12 original vertices.
 */
export function nearestCell(grid: Grid, x: number, y: number, z: number, start = -1): number {
  const { xyz, offsets, neighbors } = grid
  let best = start
  let bestDot = -2
  if (best < 0) {
    for (let i = 0; i < BASE_COUNT; i++) {
      const d = xyz[3 * i] * x + xyz[3 * i + 1] * y + xyz[3 * i + 2] * z
      if (d > bestDot) {
        bestDot = d
        best = i
      }
    }
  } else {
    bestDot = xyz[3 * best] * x + xyz[3 * best + 1] * y + xyz[3 * best + 2] * z
  }
  for (;;) {
    // Look at all of this cell's neighbours before moving to the closest.
    const from = best
    for (let k = offsets[from]; k < offsets[from + 1]; k++) {
      const n = neighbors[k]
      const d = xyz[3 * n] * x + xyz[3 * n + 1] * y + xyz[3 * n + 2] * z
      if (d > bestDot) {
        bestDot = d
        best = n
      }
    }
    if (best === from) return best
  }
}

/** Where a point falls: the three cells of its triangle and their weights (summing to 1). */
export interface Barycentric {
  cells: [number, number, number]
  weights: [number, number, number]
}

/**
 * The triangle around a point (one touching its nearest cell) and the
 * point's barycentric weights in it, for smooth interpolation between cells.
 */
export function locate(grid: Grid, x: number, y: number, z: number, nearest: number): Barycentric {
  const { xyz, triangles, triangleOffsets, cellTriangles } = grid
  let bestMin = -Infinity
  let result: Barycentric | null = null
  for (let k = triangleOffsets[nearest]; k < triangleOffsets[nearest + 1]; k++) {
    const f = cellTriangles[k]
    const a = triangles[3 * f]
    const b = triangles[3 * f + 1]
    const c = triangles[3 * f + 2]
    // Each weight is the volume the point spans with the opposite edge.
    const wa = triple(x, y, z, xyz, b, c)
    const wb = triple(x, y, z, xyz, c, a)
    const wc = triple(x, y, z, xyz, a, b)
    const min = Math.min(wa, wb, wc)
    if (min > bestMin) {
      bestMin = min
      const sum = wa + wb + wc
      result = { cells: [a, b, c], weights: [wa / sum, wb / sum, wc / sum] }
      if (min >= 0) break
    }
  }
  if (!result) throw new Error(`Cell ${nearest} has no triangles`)
  // Just outside every triangle (floating point): clamp onto the nearest edge.
  if (bestMin < 0) {
    const w = result.weights.map((v) => Math.max(0, v))
    const sum = w[0] + w[1] + w[2]
    result.weights = [w[0] / sum, w[1] / sum, w[2] / sum]
  }
  return result
}

/** p · (b × c) */
function triple(px: number, py: number, pz: number, xyz: Float64Array, b: number, c: number) {
  const bx = xyz[3 * b]
  const by = xyz[3 * b + 1]
  const bz = xyz[3 * b + 2]
  const cx = xyz[3 * c]
  const cy = xyz[3 * c + 1]
  const cz = xyz[3 * c + 2]
  return px * (by * cz - bz * cy) + py * (bz * cx - bx * cz) + pz * (bx * cy - by * cx)
}
