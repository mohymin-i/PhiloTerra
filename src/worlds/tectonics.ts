/**
 * A world's crust and plates: who owns each cell, whether the crust there is
 * thick, light continental rock or thin, dense ocean floor, how old it is,
 * how each plate moves, what kind of boundary a cell sits on, and the height
 * all that gives the surface. Heights follow two measured relationships:
 * continents float higher the thicker their crust is (Airy isostasy, with
 * Christensen & Mooney's 1995 average crust), and ocean floor sinks as it
 * ages and cools (Stein & Stein's 1992 GDH1 fit to the world's sea floor).
 */
import { fbm, simplexNoise, type Noise3 } from './noise'
import { nearestCell, type Grid } from './grid'
import { derive, type WorldParams } from './params'
import { randomBetween, randomUnitVector, seededRandom } from './random'

export const CRUST = { oceanic: 0, continental: 1 } as const
export const BOUNDARY = { none: 0, convergent: 1, divergent: 2, transform: 3 } as const
export type BoundaryType = (typeof BOUNDARY)[keyof typeof BOUNDARY]

export interface Plate {
  /** The axis it rotates around (its Euler pole), a unit vector. */
  pole: [number, number, number]
  /** Rotation rate, radians per million years. */
  omega: number
  /** Share of its area that is continental crust. */
  continentalShare: number
}

export interface World {
  params: WorldParams
  grid: Grid
  radiusKm: number
  plates: Plate[]
  /** Per cell: */
  plate: Uint8Array
  crust: Uint8Array
  thicknessKm: Float32Array
  ageMyr: Float32Array
  boundary: Uint8Array
  /** How fast the plates meet (+) or part (−) at a boundary cell, km per million years. */
  convergence: Float32Array
  /** Height volcanoes have built on top of the crust, m (hotspots, island arcs). */
  volcanic: Float32Array
  /** Metres above (+) or below (−) sea level. */
  elevation: Float32Array
}

/**
 * Average thickness of continental crust (Christensen & Mooney 1995, JGR
 * 100: about 39 km worldwide) and of oceanic crust (White, McKenzie &
 * O'Nions 1992, JGR 97: 7.1 ± 0.8 km), km.
 */
export const CONTINENTAL_KM = 39
export const OCEANIC_KM = 7
/**
 * Densities, g/cm³: average continental crust (Christensen & Mooney 1995:
 * 2.83) and the upper mantle it floats on (about 3.3).
 */
const CRUST_DENSITY = 2.83
const MANTLE_DENSITY = 3.3
/** How much the surface rises per unit of extra crust (Airy isostasy), about 0.14. */
export const ISOSTATIC_FACTOR = 1 - CRUST_DENSITY / MANTLE_DENSITY
/** Average crust stands this high, m: Earth's mean land elevation is about 840 m. */
const CONTINENT_HEIGHT = 800
/**
 * The oldest ocean floor at the start: Earth's oldest in place is about
 * 180–200 Myr (Müller et al. 2008, G-Cubed 9), since older floor has sunk
 * back into the mantle.
 */
export const MAX_OCEAN_AGE = 200

/**
 * Height of continental crust of a given thickness, m (before sea level is
 * set). Airy isostasy: each km of extra crust lifts the surface by
 * 1 − ρcrust/ρmantle ≈ 0.14 km, so Tibet's ~70 km crust stands ~5 km high.
 */
export function isostaticHeight(thicknessKm: number): number {
  return (thicknessKm - CONTINENTAL_KM) * 1000 * ISOSTATIC_FACTOR + CONTINENT_HEIGHT
}

/**
 * Depth of ocean floor of a given age, m (positive down): Stein & Stein's
 * GDH1 plate model (1992, Nature 359), fitted to the world's sea floor:
 * 2,600 m + 365 m × √age while young, levelling off towards ~5.7 km as the
 * plate stops cooling.
 */
export function oceanDepth(ageMyr: number): number {
  const t = Math.max(0, ageMyr)
  return t < 20 ? 2600 + 365 * Math.sqrt(t) : 5651 - 2473 * Math.exp(-0.0278 * t)
}

/** A plate's velocity at a point on the unit sphere: ω (pole × p) × radius, km per million years. */
export function plateVelocity(
  plate: Plate,
  x: number,
  y: number,
  z: number,
  radiusKm: number,
): [number, number, number] {
  const [px, py, pz] = plate.pole
  const k = plate.omega * radiusKm
  return [k * (py * z - pz * y), k * (pz * x - px * z), k * (px * y - py * x)]
}

/** A binary min-heap of (cost, value) pairs, for growing regions outwards. */
export class Heap {
  private costs: number[] = []
  private values: number[] = []
  get size() {
    return this.costs.length
  }
  push(cost: number, value: number) {
    const { costs, values } = this
    let i = costs.length
    costs.push(cost)
    values.push(value)
    while (i > 0) {
      const parent = (i - 1) >> 1
      if (costs[parent] <= cost) break
      costs[i] = costs[parent]
      values[i] = values[parent]
      i = parent
    }
    costs[i] = cost
    values[i] = value
  }
  /** Removes the cheapest entry: [cost, value]. */
  pop(): [number, number] {
    const { costs, values } = this
    const top: [number, number] = [costs[0], values[0]]
    const lastCost = costs.pop()!
    const lastValue = values.pop()!
    const n = costs.length
    if (n > 0) {
      let i = 0
      for (;;) {
        let child = 2 * i + 1
        if (child >= n) break
        if (child + 1 < n && costs[child + 1] < costs[child]) child++
        if (costs[child] >= lastCost) break
        costs[i] = costs[child]
        values[i] = values[child]
        i = child
      }
      costs[i] = lastCost
      values[i] = lastValue
    }
    return top
  }
}

const angle = (xyz: Float64Array, a: number, b: number) =>
  Math.acos(
    Math.min(
      1,
      xyz[3 * a] * xyz[3 * b] + xyz[3 * a + 1] * xyz[3 * b + 1] + xyz[3 * a + 2] * xyz[3 * b + 2],
    ),
  )

const noiseAt = (noise: Noise3, xyz: Float64Array, i: number, scale: number, octaves: number) =>
  fbm(noise, xyz[3 * i] * scale, xyz[3 * i + 1] * scale, xyz[3 * i + 2] * scale, octaves)

/** Splits the sphere into plates, grown outwards from random seeds at uneven speeds. */
function growPlates(grid: Grid, count: number, seed: string): Uint8Array {
  const random = seededRandom(`${seed}/plates`)
  const warp = simplexNoise(seededRandom(`${seed}/plate-edges`))
  const { xyz, offsets, neighbors } = grid
  const plate = new Uint8Array(grid.count).fill(255)
  const speed = Array.from({ length: count }, () => randomBetween(random, 0.5, 1.5))
  const heap = new Heap()
  for (let p = 0; p < count; p++) {
    const [x, y, z] = randomUnitVector(random)
    heap.push(0, nearestCell(grid, x, y, z) * 32 + p)
  }
  // Noise makes some ground cheaper to cross, so plate edges wander.
  const roughness = new Float32Array(grid.count)
  for (let i = 0; i < grid.count; i++) roughness[i] = 1 + 0.8 * noiseAt(warp, xyz, i, 3, 3)
  while (heap.size) {
    const [cost, packed] = heap.pop()
    const cell = Math.floor(packed / 32)
    const p = packed % 32
    if (plate[cell] !== 255) continue
    plate[cell] = p
    for (let k = offsets[cell]; k < offsets[cell + 1]; k++) {
      const n = neighbors[k]
      if (plate[n] !== 255) continue
      const step = (angle(xyz, cell, n) * Math.max(0.2, roughness[n])) / speed[p]
      heap.push(cost + step, n * 32 + p)
    }
  }
  return plate
}

/** The value below which a share `q` (0–1) of `values` lies. */
export function quantile(values: Float32Array, q: number): number {
  // The value a sort would put at that rank, found by selection (Hoare's
  // quickselect), without sorting the rest.
  const a = Float32Array.from(values)
  const k = Math.min(a.length - 1, Math.max(0, Math.floor(q * a.length)))
  let lo = 0
  let hi = a.length - 1
  while (lo < hi) {
    const pivot = a[(lo + hi) >> 1]
    let i = lo
    let j = hi
    while (i <= j) {
      while (a[i] < pivot) i++
      while (a[j] > pivot) j--
      if (i <= j) {
        const t = a[i]
        a[i++] = a[j]
        a[j--] = t
      }
    }
    if (k <= j) hi = j
    else if (k >= i) lo = i
    else break
  }
  return a[k]
}

/**
 * Classifies boundary cells by how the plates on either side move relative
 * to each other: towards (convergent), apart (divergent) or past
 * (transform), and returns the rate they meet at.
 */
export function classifyBoundaries(
  grid: Grid,
  plates: Plate[],
  plate: Uint8Array,
  radiusKm: number,
): { boundary: Uint8Array; convergence: Float32Array } {
  const { xyz, offsets, neighbors } = grid
  const boundary = new Uint8Array(grid.count)
  const convergence = new Float32Array(grid.count)
  for (let i = 0; i < grid.count; i++) {
    const x = xyz[3 * i]
    const y = xyz[3 * i + 1]
    const z = xyz[3 * i + 2]
    let approach = 0
    let shear = 0
    let others = 0
    for (let k = offsets[i]; k < offsets[i + 1]; k++) {
      const n = neighbors[k]
      if (plate[n] === plate[i]) continue
      const vi = plateVelocity(plates[plate[i]], x, y, z, radiusKm)
      const vn = plateVelocity(plates[plate[n]], x, y, z, radiusKm)
      const rel = [vi[0] - vn[0], vi[1] - vn[1], vi[2] - vn[2]]
      // Direction from this cell towards the neighbour, in the tangent plane.
      let dx = xyz[3 * n] - x
      let dy = xyz[3 * n + 1] - y
      let dz = xyz[3 * n + 2] - z
      const along = dx * x + dy * y + dz * z
      dx -= along * x
      dy -= along * y
      dz -= along * z
      const len = Math.hypot(dx, dy, dz)
      const toward = (rel[0] * dx + rel[1] * dy + rel[2] * dz) / len
      approach += toward
      shear += Math.hypot(
        rel[0] - toward * (dx / len),
        rel[1] - toward * (dy / len),
        rel[2] - toward * (dz / len),
      )
      others++
    }
    if (!others) continue
    approach /= others
    shear /= others
    convergence[i] = approach
    boundary[i] =
      Math.abs(approach) < 0.5 * shear
        ? BOUNDARY.transform
        : approach > 0
          ? BOUNDARY.convergent
          : BOUNDARY.divergent
  }
  return { boundary, convergence }
}

/**
 * Distance (in cells) from each cell to the nearest cell matching `from`,
 * out to `limit` steps; farther cells get `limit + 1`.
 */
function stepsFrom(grid: Grid, from: (cell: number) => boolean, limit: number): Uint8Array {
  const { offsets, neighbors } = grid
  const steps = new Uint8Array(grid.count).fill(limit + 1)
  let frontier: number[] = []
  for (let i = 0; i < grid.count; i++) {
    if (from(i)) {
      steps[i] = 0
      frontier.push(i)
    }
  }
  for (let d = 1; d <= limit && frontier.length; d++) {
    const next: number[] = []
    for (const c of frontier) {
      for (let k = offsets[c]; k < offsets[c + 1]; k++) {
        const n = neighbors[k]
        if (steps[n] > d) {
          steps[n] = d
          next.push(n)
        }
      }
    }
    frontier = next
  }
  return steps
}

/**
 * Builds a world's starting state from its params: deterministic, so the
 * same params always give the same world.
 */
export function buildWorld(params: WorldParams, grid: Grid): World {
  const derived = derive(params)
  const { radiusKm } = derived
  const { seed } = params
  const { xyz, offsets, neighbors, count } = grid
  const plateCount = derived.tectonics === 'stagnant-lid' ? 1 : params.plates
  const plate = growPlates(grid, plateCount, seed)

  // Continents: blobs of noise covering the land, plus a margin for the shelves.
  const continentNoise = simplexNoise(seededRandom(`${seed}/continents`))
  const field = new Float32Array(count)
  for (let i = 0; i < count; i++) field[i] = noiseAt(continentNoise, xyz, i, 1.6, 5)
  // Continental crust reaches past the coasts under shallow seas: on Earth it
  // covers about 41% of the surface against 29% land (Cogley 1984).
  const continentalShare = Math.min(1, Math.max(0, 1 - params.waterPct / 100 + 0.12))
  const threshold = quantile(field, 1 - continentalShare)
  const crust = new Uint8Array(count)
  for (let i = 0; i < count; i++) {
    crust[i] = continentalShare > 0 && field[i] >= threshold ? CRUST.continental : CRUST.oceanic
  }

  // Plate motions, 2–9 cm a year: ocean plates are pulled along faster by
  // their sinking edges, continents slow theirs (Forsyth & Uyeda 1975).
  const motion = seededRandom(`${seed}/motion`)
  const share = new Float64Array(plateCount)
  const area = new Float64Array(plateCount)
  for (let i = 0; i < count; i++) {
    area[plate[i]]++
    share[plate[i]] += crust[i]
  }
  const plates: Plate[] = Array.from({ length: plateCount }, (_, p) => {
    const continental = area[p] ? share[p] / area[p] : 0
    const surfaceSpeed =
      derived.tectonics === 'plates' ? randomBetween(motion, 20, 90) * (1 - 0.6 * continental) : 0
    return {
      pole: randomUnitVector(motion),
      omega: surfaceSpeed / radiusKm,
      continentalShare: continental,
    }
  })

  const { boundary, convergence } = classifyBoundaries(grid, plates, plate, radiusKm)

  // Ocean floor ages: new floor forms at divergent boundaries and ages as it
  // spreads away, at half the rate the plates part.
  const ageMyr = new Float32Array(count).fill(MAX_OCEAN_AGE)
  const heap = new Heap()
  for (let i = 0; i < count; i++) {
    if (crust[i] === CRUST.oceanic && boundary[i] === BOUNDARY.divergent) {
      ageMyr[i] = 0
      heap.push(0, i)
    }
  }
  const spreading = (i: number) => Math.max(10, -convergence[i] / 2)
  const sourceRate = new Float32Array(count)
  for (let i = 0; i < count; i++) if (ageMyr[i] === 0) sourceRate[i] = spreading(i)
  while (heap.size) {
    const [age, cell] = heap.pop()
    if (age > ageMyr[cell]) continue
    for (let k = offsets[cell]; k < offsets[cell + 1]; k++) {
      const n = neighbors[k]
      if (crust[n] !== CRUST.oceanic || plate[n] !== plate[cell]) continue
      const next = age + (angle(xyz, cell, n) * radiusKm) / sourceRate[cell]
      if (next < ageMyr[n]) {
        ageMyr[n] = Math.min(MAX_OCEAN_AGE, next)
        sourceRate[n] = sourceRate[cell]
        heap.push(next, n)
      }
    }
  }

  // Continental crust: thicker under old interiors, varied by noise. Its age
  // is older than any ocean floor's.
  const thicknessNoise = simplexNoise(seededRandom(`${seed}/thickness`))
  const thicknessKm = new Float32Array(count)
  for (let i = 0; i < count; i++) {
    if (crust[i] === CRUST.continental) {
      thicknessKm[i] = CONTINENTAL_KM + 6 * noiseAt(thicknessNoise, xyz, i, 4, 4)
      ageMyr[i] = 1000 + 1500 * (1 + noiseAt(thicknessNoise, xyz, i, 1.3, 2))
    } else {
      thicknessKm[i] = OCEANIC_KM
    }
  }

  // Where plates have long been converging, continental crust has thickened
  // into mountains, strongest at the boundary and fading inland.
  const fromConvergent = stepsFrom(grid, (i) => boundary[i] === BOUNDARY.convergent, 3)
  const rateNear = new Float32Array(count)
  for (let i = 0; i < count; i++) {
    if (boundary[i] === BOUNDARY.convergent) rateNear[i] = convergence[i]
  }
  for (let d = 1; d <= 3; d++) {
    for (let i = 0; i < count; i++) {
      if (fromConvergent[i] !== d) continue
      for (let k = offsets[i]; k < offsets[i + 1]; k++) {
        rateNear[i] = Math.max(rateNear[i], rateNear[neighbors[k]])
      }
    }
  }
  for (let i = 0; i < count; i++) {
    const d = fromConvergent[i]
    if (crust[i] !== CRUST.continental || d > 3) continue
    // Up to ~70 km at the boundary, like the Andes' crust.
    thicknessKm[i] += 30 * Math.min(1, rateNear[i] / 50) * (1 - d / 4)
  }

  const volcanic = new Float32Array(count)
  const elevation = surfaceHeights(
    { crust, thicknessKm, ageMyr, boundary, convergence, volcanic },
    params.waterPct,
  )

  return {
    params,
    grid,
    radiusKm,
    plates,
    plate,
    crust,
    thicknessKm,
    ageMyr,
    boundary,
    convergence,
    volcanic,
    elevation,
  }
}

/** What sets a surface's heights. */
export type Crust = Pick<
  World,
  'crust' | 'thicknessKm' | 'ageMyr' | 'boundary' | 'convergence' | 'volcanic'
>

/**
 * Heights from the crust (isostasy on land, age under the sea, trenches
 * where ocean floor sinks, plus volcanoes built on top), then sea level set
 * so `waterPct` of the surface is under water.
 */
export function surfaceHeights(c: Crust, waterPct: number, swell?: Float32Array): Float32Array {
  const count = c.crust.length
  const elevation = new Float32Array(count)
  for (let i = 0; i < count; i++) {
    elevation[i] =
      (c.crust[i] === CRUST.continental
        ? isostaticHeight(c.thicknessKm[i])
        : -oceanDepth(c.ageMyr[i])) +
      c.volcanic[i] +
      (swell ? swell[i] : 0)
    // Ocean floor diving under another plate leaves a trench, 3–5 km below
    // the sea floor around it (the Mariana Trench's 11 km against ~6 km),
    // less in a cell's average.
    if (c.crust[i] === CRUST.oceanic && c.boundary[i] === BOUNDARY.convergent) {
      elevation[i] -= 2500 * Math.min(1, c.convergence[i] / 40)
    }
  }
  let lowest = Infinity
  let highest = -Infinity
  for (const e of elevation) {
    lowest = Math.min(lowest, e)
    highest = Math.max(highest, e)
  }
  const seaLevel =
    waterPct <= 0 ? lowest - 1 : waterPct >= 100 ? highest + 1 : quantile(elevation, waterPct / 100)
  for (let i = 0; i < count; i++) elevation[i] -= seaLevel
  return elevation
}
