/**
 * A world's surface ocean currents: the wind-driven circulation, as in
 * Stommel (1948, Trans. AGU 29). The winds' belts (trades, westerlies,
 * polar easterlies) push on the sea; their twist (the curl of the stress),
 * balanced by the planet's rotation varying with latitude (β), sets the
 * flow across each ocean's interior (Sverdrup 1947), and the water returns
 * in narrow currents along the oceans' western shores, where friction can
 * take up the twist: the Gulf Stream and the Kuroshio. The flow is solved
 * as one transport streamfunction ψ (m³/s, depth-integrated, so the ocean
 * floor's depth drops out), r∇²ψ + β ∂ψ/∂x = curl(τ)/ρ, constant along
 * every landmass's coast. How much water goes round each landmass (round
 * Antarctica, Earth's largest current) comes from the island rule: the
 * pressure must come back to where it started round any loop, so the
 * wind's push round the island balances friction and the Coriolis force
 * on what crosses the loop (Godfrey 1989, Geophys. Astrophys. Fluid Dyn.
 * 45, here for Stommel's friction).
 *
 * Solved on a coarser icosphere than the world's (`currentsGrid`); the map
 * draws it (`currentLines` in vectors.ts) and the spot panel reads it
 * (probe.ts). It doesn't carry heat in the climate: tried on Earth's map, the
 * coarse climate grid smeared the currents' warming and cooling until the
 * winter temperatures matched Earth's worse (models.ts, "What is simplified").
 */
import { icosphere, locate, nearestCell, type Grid } from './grid'
import type { Derived } from './params'

/** The grid the currents are solved on: 10,242 cells, ~2° (220 km on Earth) apart. */
export const CURRENTS_LEVEL = 5
let solveGrid: Grid | null = null
export function currentsGrid(): Grid {
  solveGrid ??= icosphere(CURRENTS_LEVEL)
  return solveGrid
}

/** Sea water's density, kg/m³. */
const SEA_DENSITY = 1025
/**
 * The winds' stress on the sea, N/m², at the middle of each belt, from
 * Earth's yearly zonal means over the oceans (Risien & Chelton 2008, J.
 * Phys. Oceanogr. 38, from QuikSCAT): the trades push west at ~0.07, the
 * westerlies east at ~0.1 in the north and ~0.2 over the Southern Ocean,
 * the polar easterlies weakly west. Each belt's stress rises and falls as a
 * sine across it, from nothing where belts meet, which is where Earth's
 * changes sign (~30° and ~60°).
 */
const STRESS = { trades: 0.07, westerlies: 0.15, polar: 0.04 }
/**
 * Stommel's bottom friction r, 1/s, set as he set it: so Earth's western
 * boundary currents come out ~100 km wide, r = β × 100 km at 30° (the Gulf
 * Stream is ~100 km wide). It is a property of the sea floor, not the spin,
 * so other planets keep it: one spinning slower has wider, weaker currents.
 * The grid's cells are wider than that, so the β term is taken from each
 * cell's eastern neighbours (upwind, as the currents' information travels
 * west), which keeps the solution free of ripples however narrow the
 * currents: they lie along the westernmost cell of each ocean, carrying
 * the water the interior sends them.
 */
const FRICTION = ((2 * (2 * Math.PI)) / 86164 / 6.371e6) * Math.cos(Math.PI / 6) * 100e3
/**
 * Landmasses smaller than this share of the surface (~500,000 km² on Earth:
 * Borneo and Madagascar, but not Britain or Iceland) don't divide the sea:
 * the flow passes over them as if they were shallows. A choice, not a
 * measurement.
 */
const ISLAND_MIN_SHARE = 0.001
/**
 * Straits up to this many cells wide (~440 km) are closed: narrower, the
 * grid can't carry a current through. A choice, not a measurement.
 */
const STRAIT_CELLS = 2

export interface Currents {
  /** Transport streamfunction on `currentsGrid()`, m³/s; constant along each landmass's coast. */
  psi: Float64Array
  /** Water carried, m² per s (m³/s through each metre across the flow), towards the east and the north. */
  east: Float32Array
  north: Float32Array
  /** Cells of open sea (on `currentsGrid()`). */
  sea: Uint8Array
  /**
   * Each landmass that divides the sea but the largest, by one of its cells,
   * and ψ on its coast: the water passing between it and the largest, m³/s
   * (positive goes round it clockwise, seen from above).
   */
  around: { cell: number; transport: number }[]
}

/**
 * Water heading at least this steeply (20°) towards a pole comes from warmer
 * seas, towards the equator from colder ones: warm and cold currents.
 */
const HEADING = Math.sin((20 * Math.PI) / 180)
/** Water carrying less than this, m²/s (a tenth of a gyre's interior on Earth), is barely moving. */
export const SLACK = 0.3

export type CurrentKind = 'warm' | 'cold' | 'neutral'

/** Whether water flowing east and north (any units) at a latitude (any units, by its sign) is a warm or cold current. */
export function currentKind(east: number, north: number, lat: number): CurrentKind {
  const poleward = (north * Math.sign(lat)) / (Math.hypot(east, north) || 1)
  return poleward > HEADING ? 'warm' : poleward < -HEADING ? 'cold' : 'neutral'
}

/** The water carried at a point (unit vector), m²/s east and north, blended between cells; null on land. */
export function currentAt(
  currents: Currents,
  x: number,
  y: number,
  z: number,
): [number, number] | null {
  const grid = currentsGrid()
  const near = nearestCell(grid, x, y, z)
  if (!currents.sea[near]) return null
  const b = locate(grid, x, y, z, near)
  let east = 0
  let north = 0
  for (let q = 0; q < 3; q++) {
    east += b.weights[q] * currents.east[b.cells[q]]
    north += b.weights[q] * currents.north[b.cells[q]]
  }
  return [east, north]
}

/** The winds' eastward stress at a latitude, N/m², for this many circulation cells per hemisphere. */
export function windStress(latRad: number, cells: number): number {
  const width = Math.PI / 2 / cells
  const a = Math.abs(latRad)
  const k = Math.min(cells - 1, Math.floor(a / width))
  const shape = Math.sin((Math.PI * (a - k * width)) / width)
  const amplitude = k === 0 ? STRESS.trades : k % 2 === 1 ? STRESS.westerlies : STRESS.polar
  return (k % 2 === 1 ? 1 : -1) * amplitude * shape
}

/** The curl of a zonal stress, N/m³: −(1 / R cos φ) ∂(τ cos φ)/∂φ. */
function stressCurl(lat: number, cells: number, radiusM: number): number {
  const e = 1e-4
  // (At the poles themselves, its limit.)
  const latRad = Math.max(-Math.PI / 2 + 2 * e, Math.min(Math.PI / 2 - 2 * e, lat))
  const cos = Math.cos(latRad)
  const above = windStress(latRad + e, cells) * Math.cos(latRad + e)
  const below = windStress(latRad - e, cells) * Math.cos(latRad - e)
  return -(above - below) / (2 * e) / (radiusM * cos)
}

interface Operators {
  /** Unit vectors east and north per cell. */
  eastward: Float64Array
  northward: Float64Array
  /**
   * Per link, on the unit sphere: weights of the Laplacian, of the east and
   * north gradients, and of the east gradient from the eastern neighbours
   * alone (upwind).
   */
  lap: Float64Array
  gradEast: Float64Array
  gradNorth: Float64Array
  eastUpwind: Float64Array
  /** For each link from a cell to a neighbour, the centres of the two triangles they share. */
  faceA: Float64Array
  faceB: Float64Array
}

const operatorCache = new WeakMap<Grid, Operators>()

/**
 * The grid's discrete operators: a Laplacian, (2 / N h²) Σ (ψⱼ − ψᵢ) ×
 * 2·6/N… exact for quadratics on the hexagons and pentagons, and least-
 * squares gradients, exact for linear fields.
 */
function operators(grid: Grid): Operators {
  const cached = operatorCache.get(grid)
  if (cached) return cached
  const { count, xyz, offsets, neighbors, triangles, triangleOffsets, cellTriangles } = grid
  const eastward = new Float64Array(3 * count)
  const northward = new Float64Array(3 * count)
  for (let c = 0; c < count; c++) {
    const x = xyz[3 * c]
    const y = xyz[3 * c + 1]
    const z = xyz[3 * c + 2]
    // (The grid has a cell at each pole, where any direction will do for east.)
    const horizontal = Math.hypot(x, y)
    const e = horizontal > 1e-9 ? [-y / horizontal, x / horizontal, 0] : [0, 1, 0]
    eastward.set(e, 3 * c)
    // North = up × east.
    northward.set([y * e[2] - z * e[1], z * e[0] - x * e[2], x * e[1] - y * e[0]], 3 * c)
  }
  const links = neighbors.length
  const lap = new Float64Array(links)
  const gradEast = new Float64Array(links)
  const gradNorth = new Float64Array(links)
  const eastUpwind = new Float64Array(links)
  const faceA = new Float64Array(3 * links)
  const faceB = new Float64Array(3 * links)
  const centre = (t: number) => {
    const p = [0, 0, 0]
    for (let q = 0; q < 3; q++)
      for (let i = 0; i < 3; i++) p[i] += xyz[3 * triangles[3 * t + q] + i]
    const l = Math.hypot(p[0], p[1], p[2])
    return p.map((v) => v / l)
  }
  for (let c = 0; c < count; c++) {
    const n = offsets[c + 1] - offsets[c]
    let mxx = 0
    let mxy = 0
    let myy = 0
    const d: [number, number][] = []
    for (let k = offsets[c]; k < offsets[c + 1]; k++) {
      const j = neighbors[k]
      const v = [0, 1, 2].map((i) => xyz[3 * j + i] - xyz[3 * c + i])
      const de = v[0] * eastward[3 * c] + v[1] * eastward[3 * c + 1] + v[2] * eastward[3 * c + 2]
      const dn = v[0] * northward[3 * c] + v[1] * northward[3 * c + 1] + v[2] * northward[3 * c + 2]
      d.push([de, dn])
      mxx += de * de
      mxy += de * dn
      myy += dn * dn
      lap[k] = 4 / (n * (de * de + dn * dn))
      // The two triangles with both cells as corners.
      const shared: number[] = []
      for (let t = triangleOffsets[c]; t < triangleOffsets[c + 1]; t++) {
        const tri = cellTriangles[t]
        if (
          triangles[3 * tri] === j ||
          triangles[3 * tri + 1] === j ||
          triangles[3 * tri + 2] === j
        )
          shared.push(tri)
      }
      faceA.set(centre(shared[0]), 3 * k)
      faceB.set(centre(shared[1]), 3 * k)
    }
    const det = mxx * myy - mxy * mxy
    d.forEach(([de, dn], i) => {
      gradEast[offsets[c] + i] = (myy * de - mxy * dn) / det
      gradNorth[offsets[c] + i] = (mxx * dn - mxy * de) / det
    })
    // The same fit to the neighbours east of the cell (at least two, spanning north and south).
    let exx = 0
    let exy = 0
    let eyy = 0
    for (const [de, dn] of d) {
      if (de <= 1e-9) continue
      exx += de * de
      exy += de * dn
      eyy += dn * dn
    }
    const eastDet = exx * eyy - exy * exy
    d.forEach(([de, dn], i) => {
      // (Never negative, so the solution can't overshoot.)
      eastUpwind[offsets[c] + i] = de > 1e-9 ? Math.max(0, (eyy * de - exy * dn) / eastDet) : 0
    })
  }
  const ops = { eastward, northward, lap, gradEast, gradNorth, eastUpwind, faceA, faceB }
  operatorCache.set(grid, ops)
  return ops
}

/**
 * Solves A x = b by BiCGSTAB (van der Vorst 1992) with a diagonal
 * preconditioner, starting from x.
 */
function bicgstab(
  apply: (x: Float64Array, out: Float64Array) => void,
  diagonal: Float64Array,
  b: Float64Array,
  x: Float64Array,
  tolerance = 1e-7,
  maxIterations = 5000,
): void {
  const n = b.length
  const r = new Float64Array(n)
  const r0 = new Float64Array(n)
  const p = new Float64Array(n)
  const v = new Float64Array(n)
  const s = new Float64Array(n)
  const t = new Float64Array(n)
  const y = new Float64Array(n)
  const z = new Float64Array(n)
  const dot = (a: Float64Array, c: Float64Array) => {
    let sum = 0
    for (let i = 0; i < n; i++) sum += a[i] * c[i]
    return sum
  }
  apply(x, r)
  for (let i = 0; i < n; i++) r[i] = b[i] - r[i]
  r0.set(r)
  const target = tolerance * Math.sqrt(dot(b, b))
  if (Math.sqrt(dot(r, r)) <= target) return
  let rho = 1
  let alpha = 1
  let omega = 1
  for (let it = 0; it < maxIterations; it++) {
    const rhoNext = dot(r0, r)
    const beta = (rhoNext / rho) * (alpha / omega)
    rho = rhoNext
    for (let i = 0; i < n; i++) p[i] = r[i] + beta * (p[i] - omega * v[i])
    for (let i = 0; i < n; i++) y[i] = p[i] / diagonal[i]
    apply(y, v)
    alpha = rho / dot(r0, v)
    for (let i = 0; i < n; i++) s[i] = r[i] - alpha * v[i]
    if (Math.sqrt(dot(s, s)) <= target) {
      for (let i = 0; i < n; i++) x[i] += alpha * y[i]
      return
    }
    for (let i = 0; i < n; i++) z[i] = s[i] / diagonal[i]
    apply(z, t)
    omega = dot(t, s) / dot(t, t)
    for (let i = 0; i < n; i++) {
      x[i] += alpha * y[i] + omega * z[i]
      r[i] = s[i] - omega * t[i]
    }
    if (Math.sqrt(dot(r, r)) <= target) return
  }
  throw new Error('The ocean currents did not converge')
}

/**
 * The currents for a world's surface (heights on its own grid, m) and
 * planet, or null on a tidally locked world, whose winds blow straight in
 * towards the point under its star and turn no gyres in this model.
 */
export function oceanCurrents(
  worldGrid: Grid,
  elevation: ArrayLike<number>,
  d: Derived,
  dayHours: number,
): Currents | null {
  if (d.tidallyLocked) return null
  const grid = currentsGrid()
  const { count, xyz, offsets, neighbors, spacing } = grid
  const ops = operators(grid)
  const radius = d.radiusKm * 1000
  const omega = (2 * Math.PI) / (dayHours * 3600)
  const friction = FRICTION

  // Land and sea, from the nearest cell of the world's grid.
  const land = new Uint8Array(count)
  let hint = -1
  for (let c = 0; c < count; c++) {
    hint = nearestCell(worldGrid, xyz[3 * c], xyz[3 * c + 1], xyz[3 * c + 2], hint)
    land[c] = elevation[hint] > 0 ? 1 : 0
  }
  const masses = landmasses(grid, land)

  // Rows scaled by h²/r, so a cell's own coefficient is a few.
  const scale = (radius * radius * spacing * spacing) / friction
  const peclet = new Float64Array(count)
  const rhs = new Float64Array(count)
  const diagonal = new Float64Array(count)
  for (let c = 0; c < count; c++) {
    if (masses.label[c] >= 0) {
      diagonal[c] = 1
      continue
    }
    const lat = Math.asin(Math.max(-1, Math.min(1, xyz[3 * c + 2])))
    const beta = (2 * omega * Math.cos(lat)) / radius
    peclet[c] = (beta * radius * spacing * spacing) / friction
    rhs[c] = (stressCurl(lat, d.circulationCells, radius) / SEA_DENSITY) * scale
    let own = 0
    for (let k = offsets[c]; k < offsets[c + 1]; k++) {
      own -= ops.lap[k] * spacing * spacing + peclet[c] * ops.eastUpwind[k]
    }
    diagonal[c] = own
  }
  const apply = (x: Float64Array, out: Float64Array) => {
    for (let c = 0; c < count; c++) {
      if (masses.label[c] >= 0) {
        out[c] = x[c]
        continue
      }
      let sum = 0
      const xc = x[c]
      const h2 = spacing * spacing
      const p = peclet[c]
      for (let k = offsets[c]; k < offsets[c + 1]; k++) {
        sum += (ops.lap[k] * h2 + p * ops.eastUpwind[k]) * (x[neighbors[k]] - xc)
      }
      out[c] = sum
    }
  }

  // The wind-driven flow with every coast at ψ = 0, then one flow per
  // dividing landmass but the largest, with its coast at ψ = 1 and no wind.
  const base = new Float64Array(count)
  bicgstab(apply, diagonal, rhs, base)
  const unit: Float64Array[] = []
  for (let m = 1; m < masses.count; m++) {
    const b = new Float64Array(count)
    for (let c = 0; c < count; c++) if (masses.label[c] === m) b[c] = 1
    const x = b.slice()
    bicgstab(apply, diagonal, b, x)
    unit.push(x)
  }

  // Each landmass's ψ, from the island rule round a loop just off its
  // coast: ∮ (τ/ρ − rU − f k×U) · dl = 0, linear in the unknowns.
  const flow = (psi: Float64Array, c: number): [number, number] => {
    if (masses.label[c] >= 0) return [0, 0]
    let ge = 0
    let gn = 0
    for (let k = offsets[c]; k < offsets[c + 1]; k++) {
      const dpsi = psi[neighbors[k]] - psi[c]
      ge += ops.gradEast[k] * dpsi
      gn += ops.gradNorth[k] * dpsi
    }
    // U = k × ∇ψ, per metre: (−∂ψ/∂y, ∂ψ/∂x).
    return [-gn / radius, ge / radius]
  }
  /** ∮ G · dl round landmass m, for the flow ψ (and the wind if `wind`). */
  const loop = (m: number, psi: Float64Array, wind: boolean): number => {
    let sum = 0
    for (const [c, k] of masses.loops[m]) {
      const j = neighbors[k]
      const g = [0, 0, 0]
      for (const cell of [c, j]) {
        const [ue, un] = flow(psi, cell)
        const lat = Math.asin(Math.max(-1, Math.min(1, xyz[3 * cell + 2])))
        const f = 2 * omega * Math.sin(lat)
        const tau = wind ? windStress(lat, d.circulationCells) / SEA_DENSITY : 0
        // τ/ρ − rU − f k×U, where k×U = (−U_n, U_e).
        const ge = tau - friction * ue + f * un
        const gn = -friction * un - f * ue
        for (let i = 0; i < 3; i++) {
          g[i] += (ge * ops.eastward[3 * cell + i] + gn * ops.northward[3 * cell + i]) / 2
        }
      }
      // Along the face between the two cells, anticlockwise round the landmass.
      const a = ops.faceA.subarray(3 * k, 3 * k + 3)
      const b = ops.faceB.subarray(3 * k, 3 * k + 3)
      const along = [0, 1, 2].map((i) => (b[i] - a[i]) * radius)
      const out = [0, 1, 2].map((i) => xyz[3 * j + i] - xyz[3 * c + i])
      const up = [0, 1, 2].map((i) => (a[i] + b[i]) / 2)
      // up × out points anticlockwise round the landmass.
      const ccw = [
        up[1] * out[2] - up[2] * out[1],
        up[2] * out[0] - up[0] * out[2],
        up[0] * out[1] - up[1] * out[0],
      ]
      const sign = along[0] * ccw[0] + along[1] * ccw[1] + along[2] * ccw[2] > 0 ? 1 : -1
      sum += sign * (g[0] * along[0] + g[1] * along[1] + g[2] * along[2])
    }
    return sum
  }
  const islands = masses.count - 1
  const matrix = Array.from({ length: islands }, (_, i) =>
    Array.from({ length: islands }, (_, j) => loop(i + 1, unit[j], false)),
  )
  const forcing = Array.from({ length: islands }, (_, i) => -loop(i + 1, base, true))
  const levels = solveDense(matrix, forcing)
  const psi = base.slice()
  for (let m = 0; m < islands; m++) {
    for (let c = 0; c < count; c++) psi[c] += levels[m] * unit[m][c]
  }

  const east = new Float32Array(count)
  const north = new Float32Array(count)
  const sea = new Uint8Array(count)
  for (let c = 0; c < count; c++) {
    if (land[c]) continue
    sea[c] = 1
    ;[east[c], north[c]] = flow(psi, c)
  }
  return {
    psi,
    east,
    north,
    sea,
    around: masses.first.slice(1).map((cell, i) => ({ cell, transport: levels[i] })),
  }
}

interface Landmasses {
  /** Per cell, the landmass it belongs to (0 is the largest), or −1 for sea (and small islands). */
  label: Int32Array
  count: number
  /** A cell of each landmass. */
  first: number[]
  /** For each landmass, the links [cell, link index] crossing a loop one cell off its coast, from inside out. */
  loops: [number, number][][]
}

/** The landmasses that divide the sea, with those across narrow straits counted as one. */
function landmasses(grid: Grid, land: Uint8Array): Landmasses {
  const { count, offsets, neighbors } = grid
  // Connected land.
  const component = new Int32Array(count).fill(-1)
  const sizes: number[] = []
  for (let c = 0; c < count; c++) {
    if (!land[c] || component[c] >= 0) continue
    const id = sizes.length
    let size = 0
    const stack = [c]
    component[c] = id
    while (stack.length) {
      const x = stack.pop()!
      size++
      for (let k = offsets[x]; k < offsets[x + 1]; k++) {
        const n = neighbors[k]
        if (land[n] && component[n] < 0) {
          component[n] = id
          stack.push(n)
        }
      }
    }
    sizes.push(size)
  }
  const big = sizes.map((s) => s >= ISLAND_MIN_SHARE * count)
  // Across straits: spread out from the big landmasses over the sea, and
  // join two that meet within STRAIT_CELLS of sea.
  const parent = sizes.map((_, i) => i)
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])))
  const owner = new Int32Array(count).fill(-1)
  const distance = new Int32Array(count).fill(-1)
  let ring: number[] = []
  for (let c = 0; c < count; c++) {
    if (component[c] >= 0 && big[component[c]]) {
      owner[c] = component[c]
      distance[c] = 0
      ring.push(c)
    }
  }
  for (let step = 1; step <= STRAIT_CELLS && ring.length; step++) {
    const next: number[] = []
    for (const c of ring) {
      for (let k = offsets[c]; k < offsets[c + 1]; k++) {
        const n = neighbors[k]
        if (owner[n] < 0) {
          owner[n] = owner[c]
          distance[n] = step
          next.push(n)
        }
      }
    }
    ring = next
  }
  for (let c = 0; c < count; c++) {
    if (owner[c] < 0) continue
    for (let k = offsets[c]; k < offsets[c + 1]; k++) {
      const n = neighbors[k]
      if (owner[n] >= 0 && owner[n] !== owner[c] && distance[c] + distance[n] < STRAIT_CELLS + 1)
        parent[find(owner[c])] = find(owner[n])
    }
  }
  // Number the joined landmasses, largest first.
  const total = new Map<number, number>()
  sizes.forEach((s, i) => {
    if (big[i]) total.set(find(i), (total.get(find(i)) ?? 0) + s)
  })
  const order = [...total.entries()].sort((a, b) => b[1] - a[1]).map(([root]) => root)
  const index = new Map(order.map((root, i) => [root, i]))
  const label = new Int32Array(count).fill(-1)
  const first: number[] = order.map(() => -1)
  for (let c = 0; c < count; c++) {
    const comp = component[c]
    if (comp < 0 || !big[comp]) continue
    const m = index.get(find(comp))!
    label[c] = m
    if (first[m] < 0) first[m] = c
  }
  // Each landmass and the sea cells beside it; the loop crosses the links out of that.
  const loops: [number, number][][] = order.map(() => [])
  const inside = new Int32Array(count).fill(-1)
  for (let c = 0; c < count; c++) {
    if (label[c] < 0) continue
    inside[c] = label[c]
    for (let k = offsets[c]; k < offsets[c + 1]; k++) {
      const n = neighbors[k]
      if (label[n] < 0) inside[n] = label[c]
    }
  }
  for (let c = 0; c < count; c++) {
    const m = inside[c]
    if (m < 0 || label[c] >= 0) continue
    for (let k = offsets[c]; k < offsets[c + 1]; k++) {
      if (inside[neighbors[k]] !== m) loops[m].push([c, k])
    }
  }
  return { label, count: order.length, first, loops }
}

/** Solves a small dense system by Gaussian elimination with partial pivoting. */
function solveDense(a: number[][], b: number[]): number[] {
  const n = b.length
  const m = a.map((row, i) => [...row, b[i]])
  for (let col = 0; col < n; col++) {
    let pivot = col
    for (let r = col + 1; r < n; r++) if (Math.abs(m[r][col]) > Math.abs(m[pivot][col])) pivot = r
    ;[m[col], m[pivot]] = [m[pivot], m[col]]
    for (let r = col + 1; r < n; r++) {
      const f = m[r][col] / m[col][col]
      for (let k = col; k <= n; k++) m[r][k] -= f * m[col][k]
    }
  }
  const x = new Array<number>(n).fill(0)
  for (let r = n - 1; r >= 0; r--) {
    let s = m[r][n]
    for (let k = r + 1; k < n; k++) s -= m[r][k] * x[k]
    x[r] = s / m[r][r]
  }
  return x
}
