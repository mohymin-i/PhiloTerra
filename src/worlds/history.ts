/**
 * A world's history: 500 million years of plate tectonics, in 5-million-year
 * steps, kept as a compact frame every 10 million years. Each step moves
 * every plate's crust along its rotation and settles what happens where
 * plates meet or part:
 *
 * - where plates part, nothing arrives, and new ocean floor fills the gap;
 * - where crust from two plates arrives, the more buoyant stays on top
 *   (continents float; young, warm ocean floor floats better than old):
 *   sinking ocean floor raises a volcanic arc on the plate above, and
 *   colliding continents thicken into mountains;
 * - hotspots stay put in the mantle and build volcanoes on whatever plate
 *   passes over, leaving chains of islands that age away from the hotspot;
 * - plates that keep colliding fuse into one, and big continental plates
 *   eventually rift apart, so supercontinents gather and break up.
 *
 * Continental crust is almost never destroyed, so what collisions (and the
 * grid's rounding) take is given back as crust accreted onto continental
 * edges, island arcs and sinking margins first, the way continents grow.
 *
 * Mountains wear down slowly here; proper erosion (rivers) comes later.
 */
import { nearestCell, type Grid } from './grid'
import { fbm, simplexNoise } from './noise'
import { derive } from './params'
import { randomBetween, randomUnitVector, seededRandom, type Random } from './random'
import {
  BOUNDARY,
  CONTINENTAL_KM,
  CRUST,
  OCEANIC_KM,
  classifyBoundaries,
  surfaceHeights,
  type Plate,
  type World,
} from './tectonics'

export const HISTORY_MYR = 500
export const STEP_MYR = 5
/** Steps per stored frame: a frame every 10 million years. */
const STEPS_PER_FRAME = 2
export const FRAME_MYR = STEP_MYR * STEPS_PER_FRAME
export const FRAME_COUNT = HISTORY_MYR / FRAME_MYR + 1

/** "Now" or "320 million years ago". */
export function formatWorldTime(ma: number): string {
  return ma === 0 ? 'Now' : `${ma} million years ago`
}

/** One moment of a world's history, compactly (about 8 bytes a cell). */
export interface Frame {
  /** Million years before the world's present (500 … 0). */
  ma: number
  plates: Plate[]
  plate: Uint8Array
  crust: Uint8Array
  boundary: Uint8Array
  thicknessKm: Uint8Array
  ageMyr: Uint16Array
  /** Metres above (+) or below (−) sea level. */
  elevation: Int16Array
}

/** Most plates the simulation keeps track of (cell plate ids are bytes). */
const MAX_PLATES = 30
/** Thickest crust mountains build to, km (the Himalaya and Tibet are about 70). */
const MAX_THICKNESS_KM = 75
/** Crust a sinking slab adds to the volcanic arc above it, km per million years. */
const ARC_KM_PER_MYR = 0.08
/** Volcanic height an island arc or a hotspot builds, m per million years. */
const ARC_M_PER_MYR = 60
const HOTSPOT_M_PER_MYR = 320
/** Volcanoes cool, sink and wear away with this time scale, million years. */
const VOLCANO_DECAY_MYR = 40
/** Mountains wear down towards normal thickness with this time scale, million years. */
const MOUNTAIN_DECAY_MYR = 150
/**
 * Colliding cells × million years after which two plates fuse into one.
 * Soon after a collision starts, so continents weld together instead of
 * grinding each other away.
 */
const SUTURE_AFTER = 300
/** How much each colliding cell slows two plates' approach, per step (friction). */
const FRICTION_PER_CELL = 0.03
/** A rifting plate's halves drift apart at this speed each, km per million years. */
const RIFT_SPEED = 25

interface SimPlate {
  /** Angular velocity: rotation axis × rate, radians per million years. */
  w: [number, number, number]
  alive: boolean
}

/** The simulation's working state, in full precision. */
export interface Sim {
  grid: Grid
  radiusKm: number
  waterPct: number
  /** Tallest a volcano can grow, m: taller on smaller planets with weaker gravity. */
  volcanoCap: number
  plates: SimPlate[]
  plate: Uint8Array
  crust: Uint8Array
  thicknessKm: Float32Array
  ageMyr: Float32Array
  volcanic: Float32Array
  boundary: Uint8Array
  convergence: Float32Array
  hotspots: number[]
  random: Random
  riftNoise: (x: number, y: number, z: number) => number
  /** Collisions between plate pairs (key a × 64 + b), cells × million years. */
  collisions: Map<number, number>
  /** Million years since the start. */
  time: number
  nextRift: number
  /** Plates the world started with: rifts come sooner while there are fewer. */
  targetPlates: number
  /** Continental cells at the start, which accretion keeps the continents near. */
  targetContinental: number
}

const cross = (a: number[], b: number[]): [number, number, number] => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
const length = (v: number[]) => Math.hypot(v[0], v[1], v[2])

export function toPlate(p: SimPlate, continentalShare = 0): Plate {
  const omega = length(p.w)
  return {
    pole: omega ? [p.w[0] / omega, p.w[1] / omega, p.w[2] / omega] : [0, 0, 1],
    omega,
    continentalShare,
  }
}

/** Starts a history from a world's starting state. */
export function startHistory(world: World): Sim {
  const { grid, params } = world
  const random = seededRandom(`${params.seed}/history`)
  const derived = derive(params)
  // Hotspots: about one per 4% of the surface on Earth (Hawaii, Iceland, Réunion …).
  const hotspots = Array.from({ length: 8 }, () => {
    const [x, y, z] = randomUnitVector(random)
    return nearestCell(grid, x, y, z)
  })
  return {
    grid,
    radiusKm: world.radiusKm,
    waterPct: params.waterPct,
    volcanoCap: 6000 * Math.min(3, 9.81 / derived.gravity),
    plates: world.plates.map((p) => ({
      w: [p.pole[0] * p.omega, p.pole[1] * p.omega, p.pole[2] * p.omega],
      alive: true,
    })),
    plate: world.plate.slice(),
    crust: world.crust.slice(),
    thicknessKm: world.thicknessKm.slice(),
    ageMyr: world.ageMyr.slice(),
    volcanic: world.volcanic.slice(),
    boundary: world.boundary.slice(),
    convergence: world.convergence.slice(),
    hotspots,
    random,
    riftNoise: simplexNoise(seededRandom(`${params.seed}/rifts`)),
    collisions: new Map(),
    time: 0,
    // A stagnant lid is one shell: it never rifts.
    nextRift: derived.tectonics === 'plates' ? randomBetween(random, 60, 140) : Infinity,
    targetPlates: world.plates.length,
    targetContinental: world.crust.reduce((sum, c) => sum + c, 0),
  }
}

/** Rotation of a point about an axis (Rodrigues), as a function of the point. */
function rotation(w: number[], angle: number) {
  const omega = length(w)
  if (!omega || !angle) return (x: number, y: number, z: number) => [x, y, z]
  const [ax, ay, az] = [w[0] / omega, w[1] / omega, w[2] / omega]
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  return (x: number, y: number, z: number) => {
    const d = (ax * x + ay * y + az * z) * (1 - c)
    return [
      x * c + (ay * z - az * y) * s + ax * d,
      y * c + (az * x - ax * z) * s + ay * d,
      z * c + (ax * y - ay * x) * s + az * d,
    ]
  }
}

/** How well crust floats: continents above any ocean floor, young floor above old. */
const buoyancy = (sim: Sim, cell: number) =>
  sim.crust[cell] === CRUST.continental ? 1000 + sim.thicknessKm[cell] : 500 - sim.ageMyr[cell]

/** Moves the plates on by `dt` million years. */
export function step(sim: Sim, dt = STEP_MYR): void {
  const { grid } = sim
  const { xyz, offsets, neighbors, count } = grid
  const back = sim.plates.map((p) => rotation(p.w, -length(p.w) * dt))
  const ahead = sim.plates.map((p) => rotation(p.w, length(p.w) * dt))

  // Which plates' crust can reach each cell this step: push every cell along
  // its plate's motion (a plate moves up to ~4 cells a step, so its
  // neighbours alone would miss where its leading edge gets to).
  const reach = new Uint32Array(count)
  for (let s = 0; s < count; s++) {
    const p = sim.plate[s]
    const [x, y, z] = ahead[p](xyz[3 * s], xyz[3 * s + 1], xyz[3 * s + 2])
    reach[nearestCell(grid, x, y, z, s)] |= 1 << p
  }

  const plate = new Uint8Array(count)
  const crust = new Uint8Array(count)
  const thicknessKm = new Float32Array(count)
  const ageMyr = new Float32Array(count)
  const volcanic = new Float32Array(count)
  const candidates: number[] = []
  /** Cells where continents collide this step, per plate pair. */
  const colliding = new Map<number, number>()

  for (let c = 0; c < count; c++) {
    const x = xyz[3 * c]
    const y = xyz[3 * c + 1]
    const z = xyz[3 * c + 2]
    // Plates that could carry crust here: this cell's, and any whose crust
    // was pushed here or next door.
    let mask = reach[c] | (1 << sim.plate[c])
    for (let k = offsets[c]; k < offsets[c + 1]; k++) mask |= reach[neighbors[k]]
    candidates.length = 0
    for (let p = 0; mask; p++, mask >>>= 1) if (mask & 1) candidates.push(p)
    let winner = -1
    let winnerPlate = -1
    let best = -Infinity
    let sank = false
    let collidedWith = -1
    let collidedThickness = 0
    for (const p of candidates) {
      if (!sim.plates[p].alive) continue
      // Where this plate's crust here was one step ago.
      const [qx, qy, qz] = back[p](x, y, z)
      const source = nearestCell(grid, qx, qy, qz, c)
      if (sim.plate[source] !== p) continue
      const score = buoyancy(sim, source)
      let loser = source
      if (score > best) {
        loser = winner
        best = score
        winner = source
        winnerPlate = p
      }
      if (loser < 0) continue
      if (sim.crust[loser] === CRUST.oceanic) sank = true
      else {
        collidedWith = sim.plate[loser]
        collidedThickness = sim.thicknessKm[loser]
      }
    }

    if (winner < 0) {
      // The plates have parted here: new ocean floor wells up, on the plate
      // that was here (fused plates hand all their cells on, so it is alive).
      plate[c] = sim.plate[c]
      crust[c] = CRUST.oceanic
      thicknessKm[c] = OCEANIC_KM
      continue
    }
    plate[c] = winnerPlate
    crust[c] = sim.crust[winner]
    thicknessKm[c] = sim.thicknessKm[winner]
    ageMyr[c] = sim.ageMyr[winner] + dt
    volcanic[c] = sim.volcanic[winner]
    if (sank) {
      // A slab sinking beneath this plate melts and feeds volcanoes above it.
      if (crust[c] === CRUST.continental) thicknessKm[c] += ARC_KM_PER_MYR * dt
      else volcanic[c] += ARC_M_PER_MYR * dt
    }
    if (collidedWith >= 0 && crust[c] === CRUST.continental) {
      // Continents collide: the crust stacks up into mountains.
      thicknessKm[c] = Math.min(MAX_THICKNESS_KM, thicknessKm[c] + 0.3 * collidedThickness)
      const key = Math.min(winnerPlate, collidedWith) * 64 + Math.max(winnerPlate, collidedWith)
      sim.collisions.set(key, (sim.collisions.get(key) ?? 0) + dt)
      colliding.set(key, (colliding.get(key) ?? 0) + 1)
    }
  }

  // Hotspots build volcanoes on whatever passes over them.
  for (const h of sim.hotspots) {
    volcanic[h] += HOTSPOT_M_PER_MYR * dt
    for (let k = offsets[h]; k < offsets[h + 1]; k++) {
      volcanic[neighbors[k]] += 0.4 * HOTSPOT_M_PER_MYR * dt
    }
  }

  // Volcanoes subside and wear away; mountains wear down and spread out.
  const volcanoFade = Math.exp(-dt / VOLCANO_DECAY_MYR)
  const mountainFade = Math.exp(-dt / MOUNTAIN_DECAY_MYR)
  const spread = new Float32Array(count)
  for (let c = 0; c < count; c++) {
    volcanic[c] = Math.min(sim.volcanoCap, volcanic[c] * volcanoFade)
    if (crust[c] !== CRUST.continental) continue
    if (thicknessKm[c] > CONTINENTAL_KM) {
      thicknessKm[c] = CONTINENTAL_KM + (thicknessKm[c] - CONTINENTAL_KM) * mountainFade
    }
    let sum = 0
    let n = 0
    for (let k = offsets[c]; k < offsets[c + 1]; k++) {
      const nb = neighbors[k]
      if (crust[nb] === CRUST.continental) {
        sum += thicknessKm[nb]
        n++
      }
    }
    spread[c] = n ? 0.05 * (sum / n - thicknessKm[c]) : 0
  }
  for (let c = 0; c < count; c++) thicknessKm[c] += spread[c]

  sim.plate = plate
  sim.crust = crust
  sim.thicknessKm = thicknessKm
  sim.ageMyr = ageMyr
  sim.volcanic = volcanic
  sim.time += dt
  accrete(sim)

  slowCollisions(sim, colliding)
  retireConsumedPlates(sim)
  fusePlates(sim, dt)
  if (sim.time >= sim.nextRift) {
    rift(sim)
    const alive = sim.plates.filter((p) => p.alive).length
    sim.nextRift =
      sim.time +
      (alive < sim.targetPlates
        ? randomBetween(sim.random, 15, 40)
        : randomBetween(sim.random, 80, 160))
  }
  const classified = classifyBoundaries(
    grid,
    sim.plates.map((p) => toPlate(p)),
    sim.plate,
    sim.radiusKm,
  )
  sim.boundary = classified.boundary
  sim.convergence = classified.convergence
}

/** Most of the surface accretion may add in one step. */
const MAX_ACCRETION_SHARE = 0.004

/**
 * Gives back continental crust lost this step: ocean cells next to a
 * continent on the same plate become continental, island arcs and
 * subduction margins first (that's where terranes weld on), then the
 * quietest coasts.
 */
function accrete(sim: Sim) {
  const { offsets, neighbors, count } = sim.grid
  let continental = 0
  for (let c = 0; c < count; c++) continental += sim.crust[c]
  const deficit = Math.min(
    sim.targetContinental - continental,
    Math.ceil(count * MAX_ACCRETION_SHARE),
  )
  if (deficit <= 0) return
  const coast: number[] = []
  const score = new Float32Array(count)
  for (let c = 0; c < count; c++) {
    if (sim.crust[c] !== CRUST.oceanic) continue
    let touches = false
    for (let k = offsets[c]; k < offsets[c + 1] && !touches; k++) {
      const n = neighbors[k]
      touches = sim.crust[n] === CRUST.continental && sim.plate[n] === sim.plate[c]
    }
    if (!touches) continue
    coast.push(c)
    score[c] = sim.volcanic[c] + (sim.boundary[c] === BOUNDARY.convergent ? 5000 : 0)
  }
  coast.sort((a, b) => score[b] - score[a] || a - b)
  for (const c of coast.slice(0, deficit)) {
    sim.crust[c] = CRUST.continental
    // New, thin crust: low coastal plains (or the roots of an arc's volcanoes).
    sim.thicknessKm[c] = CONTINENTAL_KM - 3
    sim.ageMyr[c] = 0
  }
}

/** Cells per plate. */
function areas(sim: Sim): number[] {
  const area = new Array<number>(sim.plates.length).fill(0)
  for (const p of sim.plate) area[p]++
  return area
}

/**
 * Colliding continents resist each other: each step, two plates' angular
 * velocities move towards their area-weighted mean, more the longer their
 * collision front, so the collision winds down (momentum is conserved).
 */
function slowCollisions(sim: Sim, colliding: Map<number, number>) {
  if (!colliding.size) return
  const area = areas(sim)
  for (const [key, cells] of colliding) {
    const a = sim.plates[Math.floor(key / 64)]
    const b = sim.plates[key % 64]
    const wa = area[Math.floor(key / 64)]
    const wb = area[key % 64]
    if (!a.alive || !b.alive || !(wa + wb)) continue
    const beta = Math.min(0.6, FRICTION_PER_CELL * cells)
    for (let i = 0; i < 3; i++) {
      const mean = (a.w[i] * wa + b.w[i] * wb) / (wa + wb)
      a.w[i] += beta * (mean - a.w[i])
      b.w[i] += beta * (mean - b.w[i])
    }
  }
}

/** A plate whose last cell has sunk is gone. */
function retireConsumedPlates(sim: Sim) {
  const area = areas(sim)
  sim.plates.forEach((p, i) => {
    if (p.alive && !area[i]) p.alive = false
  })
}

/** How quickly a collision is forgotten once it stops, million years. */
const COLLISION_MEMORY_MYR = 20

/**
 * Plates that keep colliding become one, moving as their average. The record
 * of a collision fades, so only a sustained, head-on one welds plates: a
 * brief touch never adds up.
 */
function fusePlates(sim: Sim, dt: number) {
  const fade = Math.exp(-dt / COLLISION_MEMORY_MYR)
  for (const [key, amount] of sim.collisions) {
    if (amount < SUTURE_AFTER) {
      sim.collisions.set(key, amount * fade)
      continue
    }
    sim.collisions.delete(key)
    const a = Math.floor(key / 64)
    const b = key % 64
    if (!sim.plates[a].alive || !sim.plates[b].alive) continue
    const area = areas(sim)
    const [big, small] = area[a] >= area[b] ? [a, b] : [b, a]
    const total = area[big] + area[small]
    sim.plates[big].w = [0, 1, 2].map(
      (i) => (sim.plates[big].w[i] * area[big] + sim.plates[small].w[i] * area[small]) / total,
    ) as [number, number, number]
    sim.plates[small].alive = false
    for (let c = 0; c < sim.plate.length; c++) if (sim.plate[c] === small) sim.plate[c] = big
  }
}

/** Splits a big plate, preferably one carrying continents, along a wandering line. */
function rift(sim: Sim) {
  const { xyz } = sim.grid
  const area = areas(sim)
  const continental = new Array<number>(sim.plates.length).fill(0)
  for (let c = 0; c < sim.plate.length; c++) continental[sim.plate[c]] += sim.crust[c]
  let target = -1
  let bestScore = 0
  sim.plates.forEach((p, i) => {
    const score = p.alive ? area[i] * (0.5 + continental[i] / Math.max(1, area[i])) : 0
    if (score > bestScore) {
      bestScore = score
      target = i
    }
  })
  let slot = sim.plates.findIndex((p) => !p.alive)
  if (target < 0 || area[target] < sim.plate.length / 20) return
  if (slot < 0) {
    if (sim.plates.length >= MAX_PLATES) return
    slot = sim.plates.length
    sim.plates.push({ w: [0, 0, 0], alive: false })
  }
  // The plate's centre, and a random direction across it for the rift.
  const centre = [0, 0, 0]
  for (let c = 0; c < sim.plate.length; c++) {
    if (sim.plate[c] !== target) continue
    for (let i = 0; i < 3; i++) centre[i] += xyz[3 * c + i]
  }
  const cl = length(centre) || 1
  const mid = centre.map((v) => v / cl)
  const along = cross(mid, randomUnitVector(sim.random))
  const al = length(along) || 1
  const normal = along.map((v) => v / al)
  for (let c = 0; c < sim.plate.length; c++) {
    if (sim.plate[c] !== target) continue
    const x = xyz[3 * c]
    const y = xyz[3 * c + 1]
    const z = xyz[3 * c + 2]
    const side = normal[0] * x + normal[1] * y + normal[2] * z
    if (side + 0.12 * fbm(sim.riftNoise, 3 * x, 3 * y, 3 * z, 3) > 0) sim.plate[c] = slot
  }
  // The halves turn apart about an axis through the rift, so they part across it.
  const axis = cross(mid, normal)
  const k = RIFT_SPEED / sim.radiusKm
  const w = sim.plates[target].w
  sim.plates[slot] = {
    w: [w[0] + k * axis[0], w[1] + k * axis[1], w[2] + k * axis[2]],
    alive: true,
  }
  sim.plates[target].w = [w[0] - k * axis[0], w[1] - k * axis[1], w[2] - k * axis[2]]
}

/** A compact frame of the simulation's current state. */
export function frameOf(sim: Sim, ma: number): Frame {
  const count = sim.plate.length
  const elevation = surfaceHeights(sim, sim.waterPct)
  const area = areas(sim)
  const continental = new Array<number>(sim.plates.length).fill(0)
  for (let c = 0; c < count; c++) continental[sim.plate[c]] += sim.crust[c]
  const frame: Frame = {
    ma,
    plates: sim.plates.map((p, i) => toPlate(p, area[i] ? continental[i] / area[i] : 0)),
    plate: sim.plate.slice(),
    crust: sim.crust.slice(),
    boundary: sim.boundary.slice(),
    thicknessKm: new Uint8Array(count),
    ageMyr: new Uint16Array(count),
    elevation: new Int16Array(count),
  }
  for (let c = 0; c < count; c++) {
    frame.thicknessKm[c] = Math.round(sim.thicknessKm[c])
    frame.ageMyr[c] = Math.min(65535, Math.round(sim.ageMyr[c]))
    frame.elevation[c] = Math.max(-32768, Math.min(32767, Math.round(elevation[c])))
  }
  return frame
}

/**
 * The whole history, frame by frame from 500 million years ago to now. A
 * generator, so a caller can show each frame as it is ready.
 */
export function* history(world: World): Generator<Frame> {
  const sim = startHistory(world)
  yield frameOf(sim, HISTORY_MYR)
  for (let f = 1; f < FRAME_COUNT; f++) {
    for (let s = 0; s < STEPS_PER_FRAME; s++) step(sim)
    yield frameOf(sim, HISTORY_MYR - f * FRAME_MYR)
  }
}
