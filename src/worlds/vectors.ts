/**
 * Map overlays for a moment of a world's history, as GeoJSON: the plate
 * boundaries (by type), arrows for how the plates are moving, the hotspots
 * and the names of places, built in the worker for each frame; and the
 * rivers and ocean currents, for each frame and climate.
 */
import type { Feature, FeatureCollection, LineString, MultiLineString, Point } from 'geojson'
import { currentKind, currentsGrid, type CurrentKind, type Currents } from './currents'
import { icosphere, nearestCell, vectorToLatLon, type Grid } from './grid'
import type { Frame } from './history'
import type { Hydrology } from './hydrology'
import type { Region, RegionKind } from './regions'
import { BOUNDARY, CRUST, plateVelocity } from './tectonics'

export interface WorldVectors {
  boundaries: FeatureCollection<MultiLineString, { kind: BoundaryKind }>
  motion: FeatureCollection<LineString, { speed: number }>
  hotspots: FeatureCollection<Point>
  /** A label for each named region, at its middle; `share` is of the planet's surface. */
  labels: FeatureCollection<Point, { name: string; kind: RegionKind; share: number }>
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

type Vec3 = [number, number, number]

/** The middle of the edge between two cells (not of unit length). */
const mid = (xyz: Float64Array, a: number, b: number): Vec3 => [
  (xyz[3 * a] + xyz[3 * b]) / 2,
  (xyz[3 * a + 1] + xyz[3 * b + 1]) / 2,
  (xyz[3 * a + 2] + xyz[3 * b + 2]) / 2,
]

/**
 * The lines between plates: through each triangle whose corners lie on
 * different plates, joining the middles of the edges that cross a boundary
 * (via the triangle's centre where three plates meet). Each piece goes to
 * `emit` with its kind, its ends (directions, not of unit length) and the two
 * cells it runs between.
 */
function traceBoundaries(
  grid: Grid,
  frame: Frame,
  emit: (kind: BoundaryKind, a: Vec3, b: Vec3, between: [number, number]) => void,
) {
  const { xyz, triangles } = grid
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
      const first = kindOf(...crossing[0])
      const kind = first ?? kindOf(...crossing[1])
      const ends = [mid(xyz, ...crossing[0]), mid(xyz, ...crossing[1])] as const
      if (kind) emit(kind, ...ends, crossing[first ? 0 : 1])
    } else {
      const centre: Vec3 = [0, 1, 2].map(
        (i) => xyz[3 * v[0] + i] + xyz[3 * v[1] + i] + xyz[3 * v[2] + i],
      ) as Vec3
      for (const edge of crossing) {
        const kind = kindOf(...edge)
        if (kind) emit(kind, mid(xyz, ...edge), centre, edge)
      }
    }
  }
}

function boundaryLines(grid: Grid, frame: Frame): WorldVectors['boundaries'] {
  const lines: Record<BoundaryKind, Lonlat[][]> = { convergent: [], divergent: [], transform: [] }
  traceBoundaries(grid, frame, (kind, a, b) =>
    lines[kind].push(segment(toLonLat(...a), toLonLat(...b))),
  )
  return {
    type: 'FeatureCollection',
    features: (Object.keys(lines) as BoundaryKind[]).map((kind) => ({
      type: 'Feature',
      properties: { kind },
      geometry: { type: 'MultiLineString', coordinates: lines[kind] },
    })),
  }
}

/** How far each kind of plate boundary runs, km. */
export interface BoundaryLengths {
  /** Ocean floor sinking under another plate. */
  trenches: number
  /** Continents meeting, where neither sinks. */
  collisions: number
  /** Plates parting: mid-ocean ridges and rifts. */
  ridges: number
  /** Plates sliding past each other. */
  transforms: number
}

/**
 * The lines on the map step between cells, so they run this much longer than
 * the boundary they follow: measured on great circles (vectors.test.ts).
 */
const RAGGEDNESS = 1.095

export function boundaryLengths(grid: Grid, frame: Frame, radiusKm: number): BoundaryLengths {
  const km: BoundaryLengths = { trenches: 0, collisions: 0, ridges: 0, transforms: 0 }
  traceBoundaries(grid, frame, (kind, [ax, ay, az], [bx, by, bz], [c, d]) => {
    const cross = Math.hypot(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx)
    const length = (Math.atan2(cross, ax * bx + ay * by + az * bz) * radiusKm) / RAGGEDNESS
    if (kind === 'divergent') km.ridges += length
    else if (kind === 'transform') km.transforms += length
    else if (frame.crust[c] === CRUST.continental && frame.crust[d] === CRUST.continental)
      km.collisions += length
    else km.trenches += length
  })
  return km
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

/** The cell's place as a point. */
const cellPoint = (grid: Grid, c: number): Point => ({
  type: 'Point',
  coordinates: toLonLat(grid.xyz[3 * c], grid.xyz[3 * c + 1], grid.xyz[3 * c + 2]),
})

export function worldVectors(
  grid: Grid,
  frame: Frame,
  radiusKm: number,
  regions: Region[] = [],
): WorldVectors {
  return {
    boundaries: boundaryLines(grid, frame),
    motion: motionArrows(grid, frame, radiusKm),
    hotspots: {
      type: 'FeatureCollection',
      features: frame.hotspots.map((h) => ({
        type: 'Feature',
        properties: {},
        geometry: cellPoint(grid, h),
      })),
    },
    labels: {
      type: 'FeatureCollection',
      features: regions.map((r) => ({
        type: 'Feature',
        properties: { name: r.name, kind: r.kind, share: r.share },
        geometry: cellPoint(grid, r.cell),
      })),
    },
  }
}

/** Rivers carrying at least this much are drawn, m³/s (Earth has about a hundred). */
export const RIVER_MIN = 1000

export type Rivers = FeatureCollection<LineString, { flow: number }>

/**
 * The rivers: a smooth curve through each river cell, from where its main
 * tributary comes in to where it hands its water on (the coast, a lake's
 * shore, or the river it joins), so the grid's zigzags don't show.
 */
export function riverLines(grid: Grid, elevation: Int16Array, water: Hydrology): Rivers {
  const { xyz, count } = grid
  const { downstream, discharge, lake } = water
  const isRiver = (c: number) => elevation[c] > 0 && !lake[c] && discharge[c] >= RIVER_MIN
  // Each river cell's main source: the biggest flow coming in (a lake
  // spilling out counts).
  const main = new Int32Array(count).fill(-1)
  for (let c = 0; c < count; c++) {
    const d = downstream[c]
    if (d < 0 || !isRiver(d) || elevation[c] <= 0 || discharge[c] < RIVER_MIN) continue
    if (main[d] < 0 || discharge[c] > discharge[main[d]]) main[d] = c
  }
  const point = (c: number) => [xyz[3 * c], xyz[3 * c + 1], xyz[3 * c + 2]]
  const halfway = (a: number, b: number) => point(a).map((v, i) => (v + xyz[3 * b + i]) / 2)
  /** Where a river cell's curve starts, bends and ends (3D). */
  const curve = (c: number) => {
    const d = downstream[c]
    return [main[c] >= 0 ? halfway(main[c], c) : point(c), point(c), halfway(c, d)]
  }
  const features: Rivers['features'] = []
  for (let c = 0; c < count; c++) {
    if (!isRiver(c) || downstream[c] < 0) continue
    const [a, b, e] = curve(c)
    const points: number[][] = []
    for (const t of [0, 0.25, 0.5, 0.75, 1]) {
      points.push([0, 1, 2].map((i) => (1 - t) ** 2 * a[i] + 2 * t * (1 - t) * b[i] + t * t * e[i]))
    }
    // A tributary runs on to the middle of the river it joins.
    const d = downstream[c]
    if (isRiver(d) && main[d] !== c && downstream[d] >= 0) {
      const [da, db, de] = curve(d)
      points.push([0, 1, 2].map((i) => (da[i] + 2 * db[i] + de[i]) / 4))
    }
    const coordinates: Lonlat[] = []
    for (const [x, y, z] of points) {
      const next = toLonLat(x, y, z)
      coordinates.push(coordinates.length ? segment(coordinates.at(-1)!, next)[1] : next)
    }
    features.push({
      type: 'Feature',
      properties: { flow: Math.round(discharge[c]) },
      geometry: { type: 'LineString', coordinates },
    })
  }
  return { type: 'FeatureCollection', features }
}

/** Streamlines are drawn this far apart in the water they carry, m³/s (Earth's Gulf Stream gets ~4). */
export const CURRENT_STEP = 5e6
/** Arrowheads every this many pieces of a line (~1,500 km on Earth), each this long (radians, ~90 km). */
const CURRENT_ARROW_EVERY = 7
const CURRENT_ARROW = 0.014

export type CurrentLines = FeatureCollection<LineString, { kind: CurrentKind }>

/**
 * The currents as streamlines: contours of the transport streamfunction,
 * every CURRENT_STEP, so each pair of neighbouring lines carries that much
 * water between them and the lines crowd together where the flow is
 * strong. Each runs the way the water flows (higher ψ on its right),
 * coloured by where its water comes from, with arrowheads along it.
 */
export function currentLines(currents: Currents): CurrentLines {
  const grid = currentsGrid()
  const { xyz, triangles } = grid
  const { psi } = currents
  // Pieces of contour through each triangle, keyed by the edges they cross.
  interface Piece {
    from: string
    to: string
    a: Vec3
    b: Vec3
  }
  const pieces: Piece[] = []
  const crossing = (i: number, j: number, level: number, index: number): [string, Vec3] => {
    const t = (level - psi[i]) / (psi[j] - psi[i])
    const p: Vec3 = [0, 0, 0]
    for (let k = 0; k < 3; k++) p[k] = xyz[3 * i + k] + t * (xyz[3 * j + k] - xyz[3 * i + k])
    return [`${Math.min(i, j)}:${Math.max(i, j)}:${index}`, p]
  }
  for (let f = 0; f < triangles.length / 3; f++) {
    const corners = [triangles[3 * f], triangles[3 * f + 1], triangles[3 * f + 2]]
    const values = corners.map((c) => psi[c])
    const low = Math.min(...values)
    const high = Math.max(...values)
    // Levels halfway between steps, so none runs along the coast of the
    // largest landmass, where ψ is 0.
    for (
      let index = Math.ceil(low / CURRENT_STEP - 0.5);
      (index + 0.5) * CURRENT_STEP < high;
      index++
    ) {
      const level = (index + 0.5) * CURRENT_STEP
      const ends: [string, Vec3][] = []
      for (let e = 0; e < 3; e++) {
        const i = corners[e]
        const j = corners[(e + 1) % 3]
        if (psi[i] < level !== psi[j] < level) ends.push(crossing(i, j, level, index))
      }
      if (ends.length !== 2) continue
      // Higher ψ on the right of the way it runs: right is along × up.
      const hi = corners[values.indexOf(high)]
      const [[ka, a], [kb, b]] = ends
      const along = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
      const up = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]
      const right = [
        along[1] * up[2] - along[2] * up[1],
        along[2] * up[0] - along[0] * up[2],
        along[0] * up[1] - along[1] * up[0],
      ]
      const toHigh = [0, 1, 2].map((k) => xyz[3 * hi + k] - up[k])
      const forward = right[0] * toHigh[0] + right[1] * toHigh[1] + right[2] * toHigh[2] > 0
      pieces.push(forward ? { from: ka, to: kb, a, b } : { from: kb, to: ka, a: b, b: a })
    }
  }
  // Chain the pieces into lines, end to start.
  const byStart = new Map<string, number>()
  const ends = new Set<string>()
  pieces.forEach((p, i) => {
    byStart.set(p.from, i)
    ends.add(p.to)
  })
  const used = new Uint8Array(pieces.length)
  const lines: Vec3[][] = []
  const follow = (first: number) => {
    const line: Vec3[] = [pieces[first].a]
    for (
      let i: number | undefined = first;
      i !== undefined && !used[i];
      i = byStart.get(pieces[i].to)
    ) {
      used[i] = 1
      line.push(pieces[i].b)
    }
    if (line.length > 2) lines.push(line)
  }
  // Lines that start somewhere (at the edge of a degenerate patch) first, then closed loops.
  pieces.forEach((p, i) => {
    if (!ends.has(p.from)) follow(i)
  })
  pieces.forEach((_, i) => {
    if (!used[i]) follow(i)
  })

  const features: CurrentLines['features'] = []
  const kindOf = (a: Vec3, b: Vec3): CurrentKind => {
    const step = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
    const length = Math.hypot(step[0], step[1], step[2]) || 1
    const z = (a[2] + b[2]) / 2
    // Northward: the step's share along the local north, (−z x, −z y, x² + y²)/√(x² + y²).
    const x = (a[0] + b[0]) / 2
    const y = (a[1] + b[1]) / 2
    const horizontal = Math.hypot(x, y) || 1e-9
    const north =
      (-z * x * step[0] - z * y * step[1] + horizontal * horizontal * step[2]) / horizontal
    return currentKind(Math.sqrt(Math.max(0, length * length - north * north)), north, z)
  }
  const push = (points: Vec3[], kind: CurrentKind) => {
    const coordinates: Lonlat[] = []
    for (const [x, y, z] of points) {
      const next = toLonLat(x, y, z)
      coordinates.push(coordinates.length ? segment(coordinates.at(-1)!, next)[1] : next)
    }
    features.push({
      type: 'Feature',
      properties: { kind },
      geometry: { type: 'LineString', coordinates },
    })
  }
  for (const line of lines) {
    // Each piece's kind, by the heading over a few pieces around it, so a
    // wiggle doesn't change its colour.
    const kinds = line.slice(1).map((_, i) => {
      const a = line[Math.max(0, i - 2)]
      const b = line[Math.min(line.length - 1, i + 3)]
      return kindOf(a, b)
    })
    let start = 0
    for (let i = 1; i <= kinds.length; i++) {
      if (i < kinds.length && kinds[i] === kinds[start]) continue
      // (Runs overlap by a point, so the line stays joined.)
      push(line.slice(start, i + 1), kinds[start])
      start = i
    }
    // Arrowheads: two barbs back from a point, ±25° either side of the way it runs.
    for (let i = CURRENT_ARROW_EVERY; i < line.length; i += 2 * CURRENT_ARROW_EVERY) {
      const tip = line[i]
      const back = [0, 1, 2].map((k) => line[i - 1][k] - tip[k])
      const tl = Math.hypot(tip[0], tip[1], tip[2])
      const t = tip.map((v) => v / tl)
      // Back along the line, flattened onto the surface, and the side direction.
      const dot = back[0] * t[0] + back[1] * t[1] + back[2] * t[2]
      const flat = back.map((v, k) => v - dot * t[k])
      const fl = Math.hypot(flat[0], flat[1], flat[2]) || 1
      const b = flat.map((v) => v / fl)
      const side = [t[1] * b[2] - t[2] * b[1], t[2] * b[0] - t[0] * b[2], t[0] * b[1] - t[1] * b[0]]
      const barb = (sign: number): Vec3 => {
        const p = [0, 1, 2].map(
          (k) => t[k] + CURRENT_ARROW * (Math.cos(0.44) * b[k] + sign * Math.sin(0.44) * side[k]),
        )
        return [p[0], p[1], p[2]]
      }
      push([barb(1), [t[0], t[1], t[2]], barb(-1)], kinds[Math.min(kinds.length - 1, i - 1)])
    }
  }
  return { type: 'FeatureCollection', features }
}
