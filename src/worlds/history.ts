/**
 * A world's history: 500 million years of plate tectonics, in 5-million-year
 * steps, kept as a compact frame every 10 million years. As in plate
 * reconstructions (GPlates), each plate carries its crust in its own frame
 * and turns about its Euler pole; every step reads each plate's crust
 * through its total rotation so far (so slow plates still move, with no
 * rounding piling up step after step) and settles what happens where plates
 * meet or part:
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
 * Rivers wear the land down and carry it into basins and onto the shelves
 * (erosion.ts), so ranges stand high while they are pushed up and wear
 * away once they're not.
 */
import { shoreRoughness, wearShores } from './coasts'
import { erode } from './erosion'
import { nearestCell, type Grid } from './grid'
import { fbm, simplexNoise } from './noise'
import { derive } from './params'
import { MEAN_ROCK, rockFactor, rockProvinces } from './rocks'
import { randomBetween, randomUnitVector, seededRandom, type Random } from './random'
import {
  BOUNDARY,
  CONTINENTAL_KM,
  CRUST,
  Heap,
  marginProfile,
  OCEANIC_KM,
  thinMargins,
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
  /** Volcanoes built on the crust (hotspots, island arcs), hundreds of metres. */
  volcanic: Uint8Array
  /** How readily continental rock wears away: its lithology factor × 100 (rocks.ts; 0 on ocean floor). */
  rock: Uint8Array
  /** Cells over the hotspots (fixed in the mantle, so the same in every frame). */
  hotspots: number[]
}

/** Most plates the simulation keeps track of (cell plate ids are bytes). */
export const MAX_PLATES = 30
/**
 * Thickest crust gets, km: Tibet's and the Andes' reach ~70–75 km
 * (Christensen & Mooney 1995). Thicker roots turn dense (eclogite) and
 * founder into the mantle.
 */
const MAX_THICKNESS_KM = 75
/**
 * Crust a sinking slab adds to the arc above it, km per million years: arcs
 * gain about 30–95 km³ of magma per km of arc per Myr (Reymer & Schubert
 * 1984; Dimalanta et al. 2002), here spread over a ~100 km-wide cell.
 */
const ARC_KM_PER_MYR = 0.3
/** Height that crust lifts an island arc by, m per Myr (isostasy, arc crust ~2.9 g/cm³). */
const ARC_M_PER_MYR = ARC_KM_PER_MYR * 1000 * (1 - 2.9 / 3.3)
/**
 * Magma a typical hotspot erupts, km³ a year. Hawaii, the strongest, erupts
 * about 0.2 (Robinson & Eakins 2006); plumes carry ~55 Mg/s of buoyancy over
 * 37 hotspots, 8.7 of it Hawaii's (Sleep 1990), so the average one gets a
 * sixth of Hawaii's, taking magma to go with buoyancy.
 */
const HOTSPOT_KM3_PER_YEAR = 0.034
/** The share of a hotspot's output its neighbours get, against 1 for its own cell. */
const HOTSPOT_SPREAD = 0.4
/** How many parts a step's eruptions are laid down in, along the plate's path. */
const ERUPTIONS = 5
/**
 * A hotspot's volcanoes weigh down the plate they stand on, which bends like
 * an elastic sheet this thick, km (Watts 1978, J. Geophys. Res. 83: 20–30
 * along the Hawaiian–Emperor chain), so most of what erupts ends up below the
 * old surface. Young's modulus (Pa) and Poisson's ratio are the usual ones.
 */
const ELASTIC_KM = 25
const YOUNG = 1e11
const POISSON = 0.25
/** Densities, kg/m³: the mantle, volcanic rock, seawater. */
const MANTLE = 3300
const VOLCANIC_ROCK = 2900
const SEAWATER = 1030
/**
 * As high as a hotspot's volcanoes stand on a moving plate, m, as a cell's
 * average, on ocean floor and on continents. From Earth's highest in ETOPO
 * averaged over a world's cells, against ground of the same kind around them:
 * the island of Hawaii stands 4.65 km up and Ethiopia's plateau (by Lake Tana)
 * 1.87 km, 1 km of each taken as swell.
 */
const HOTSPOT_CAP_M: Record<number, number> = { [CRUST.oceanic]: 3650, [CRUST.continental]: 870 }
/** The tallest any volcano grows on an Earth-sized planet, m, as a cell's average. */
const VOLCANO_CAP_M = 6000
/**
 * The broad swell a hotspot's plume pushes up, fixed over the plume: about
 * 1 km high and 1,000 km across, like Hawaii's (Crough 1983).
 */
const SWELL_M = 1000
const SWELL_KM = 500
/**
 * Volcanoes built on a plate (hotspot chains, island arcs) sink and wear
 * down slowly, million years: seamounts keep most of their height for
 * tens of millions of years as they ride away (the Emperor chain).
 */
const VOLCANO_DECAY_MYR = 150
/**
 * Colliding area × time, in km² × million years, after which two plates fuse
 * into one (an area, not cells, so it means the same on any grid or planet):
 * tuned, after India, which slowed from ~15 to ~5 cm a year as it hit Asia
 * (Patriat & Achache 1984) and is now welded to it.
 */
const SUTURE_AFTER = 3.74e6
/**
 * The average plate speed, km per Myr: Earth's plates move ~4 cm a year on
 * average (DeMets, Gordon & Argus 2010, MORVEL). Driving forces set which
 * plates move fast and where; this sets the overall pace.
 */
const MEAN_SPEED = 40
/**
 * A plate this big, as a share of the surface, counts towards the number the
 * player picked, and a part cut off from its plate becomes one of its own from
 * this size up. Eleven of Earth's plates are bigger (India and Australia
 * apart; Wikipedia, List of tectonic plates); it has dozens of smaller ones.
 */
const OWN_PLATE = 0.01
/** Plates take on a new motion over this time, million years. */
const DRIVE_RESPONSE_MYR = 20
/**
 * Fastest a plate's surface moves, km per Myr: ~12 cm a year. Fast plates
 * today move 8–10 (Cocos, Pacific); India peaked near 18 before hitting Asia.
 */
const MAX_SPEED = 120
/** A rift's halves part at this speed each, km per Myr: ~3 cm a year in all, like the Atlantic. */
const RIFT_SPEED = 15
/**
 * Ocean floor this old (Myr) along a plate's own continent is dense enough
 * to founder: the margin breaks and a new subduction zone starts (the
 * Wilson cycle; Stern 2004). Earth's 76 ancient passive margins of known
 * lifespan lasted 181 Myr on average, and today's are at most 180 Myr old
 * (Bradley 2008). Here too many wait longer: over a world's last 200 Myr their
 * floor averages ~167 Myr against 104 on Earth today, a third of it over 180.
 * Starting trenches twice as often brings the ocean floor's mean age down by
 * only ~13 Myr and makes trenches, already too long, a fifth longer.
 */
const FOUNDER_AGE = 180
/**
 * How long a stretch of such a margin breaks at once, km: from the length of
 * the Izu–Bonin–Mariana arc to that of the Peru–Chile trench (Wikipedia). And
 * how fast its floor starts to sink, km per Myr (tuned).
 */
const FOUNDER_KM: [number, number] = [2800, 5900]
const FOUNDER_SPEED = 20
/**
 * A continent breaks from the floor beside it only if it is bigger than this
 * share of the surface (5 million km², over half of Australia; tuned);
 * smaller pieces ride with the ocean floor around them.
 */
const FOUNDER_CONTINENT = 0.01
/**
 * At most one new subduction zone per this many Myr (random within), and none
 * while there are 1.5× as many plates as at the start. Tuned, so that plates'
 * number, speeds and ocean floor come out near Earth's. More than a dozen have
 * started in the last hundred million years (Crameri et al. 2020), most of
 * them near an older one; here they all begin at a continent's old margin, so
 * they are fewer.
 */
const FOUNDER_EVERY: [number, number] = [10, 20]

interface SimPlate {
  /** Angular velocity: Euler pole × rate, radians per million years (in the mantle's frame). */
  w: [number, number, number]
  /** Rotation from the plate's own frame to the world, row-major 3 × 3. */
  frame: Float64Array
  alive: boolean
  /** The plate's crust in its own frame, by grid cell. */
  owned: Uint8Array
  crust: Uint8Array
  thickness: Float32Array
  /** When the crust formed, million years from the start (age = now − born). */
  born: Float32Array
  volcanic: Float32Array
}

/** The simulation's working state, in full precision. */
export interface Sim {
  grid: Grid
  radiusKm: number
  waterPct: number
  /** Tallest a volcano can grow, m: taller on smaller planets with weaker gravity. */
  volcanoCap: number
  /** Tallest a hotspot's volcanoes can grow, m, by the crust there. */
  hotspotCap: Record<number, number>
  /** Height a hotspot adds to the cell over it, m per million years, by the crust there. */
  hotspotRate: Record<number, number>
  /** The hotspots' swells, m per cell (fixed over the plumes, so not carried by plates). */
  swell: Float32Array
  plates: SimPlate[]
  /** The world now, per grid cell: which plate shows here, and which of its cells. */
  plate: Uint8Array
  ref: Int32Array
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
  /** The rock of each province of crust, by when it formed (rocks.ts). */
  provinces: Float32Array
  /** Million years since the start. */
  time: number
  nextRift: number
  /** Plates the world started with: rifts come sooner while there are fewer. */
  targetPlates: number
  /** Continental cells at the start, which accretion keeps the continents near. */
  targetContinental: number
  /** When a passive margin may next break into a subduction zone, Myr from the start. */
  nextFounder: number
  /** One shell that never moves (a small planet): no rifts, no new trenches. */
  stagnant: boolean
}

type Mat3 = Float64Array

const IDENTITY = Float64Array.of(1, 0, 0, 0, 1, 0, 0, 0, 1)

/** Rotation by `angle` about the axis of `w` (Rodrigues), as a matrix. */
function axisAngle(w: number[], angle: number): Mat3 {
  const omega = Math.hypot(w[0], w[1], w[2])
  if (!omega || !angle) return IDENTITY.slice()
  const x = w[0] / omega
  const y = w[1] / omega
  const z = w[2] / omega
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  const t = 1 - c
  return Float64Array.of(
    t * x * x + c,
    t * x * y - s * z,
    t * x * z + s * y,
    t * x * y + s * z,
    t * y * y + c,
    t * y * z - s * x,
    t * x * z - s * y,
    t * y * z + s * x,
    t * z * z + c,
  )
}

function multiply(a: Mat3, b: Mat3): Mat3 {
  const m = new Float64Array(9)
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      m[3 * i + j] = a[3 * i] * b[j] + a[3 * i + 1] * b[3 + j] + a[3 * i + 2] * b[6 + j]
    }
  }
  return m
}

/** The grid cell of a plate's own frame that is at world cell `c` (Mᵀ x), from a hint. */
function frameCell(grid: Grid, m: Mat3, c: number, hint: number): number {
  const x = grid.xyz[3 * c]
  const y = grid.xyz[3 * c + 1]
  const z = grid.xyz[3 * c + 2]
  return nearestCell(
    grid,
    m[0] * x + m[3] * y + m[6] * z,
    m[1] * x + m[4] * y + m[7] * z,
    m[2] * x + m[5] * y + m[8] * z,
    hint,
  )
}

/** Where a plate-frame cell is in the world now (M x), as the nearest grid cell. */
function worldCell(grid: Grid, m: Mat3, r: number, hint: number): number {
  const x = grid.xyz[3 * r]
  const y = grid.xyz[3 * r + 1]
  const z = grid.xyz[3 * r + 2]
  return nearestCell(
    grid,
    m[0] * x + m[1] * y + m[2] * z,
    m[3] * x + m[4] * y + m[5] * z,
    m[6] * x + m[7] * y + m[8] * z,
    hint,
  )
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
  const lightness = Math.min(3, 9.81 / derived.gravity)
  // Hotspots: eight, about as many deep-mantle plumes as Courtillot et al. (2003)
  // find among Earth's ~49 hotspots (Hawaii, Iceland, Réunion …).
  const hotspots = Array.from({ length: 8 }, () => {
    const [x, y, z] = randomUnitVector(random)
    return nearestCell(grid, x, y, z)
  })
  const born = world.ageMyr.map((a) => -a)
  const plates: SimPlate[] = world.plates.map((p, i) => ({
    w: [p.pole[0] * p.omega, p.pole[1] * p.omega, p.pole[2] * p.omega],
    frame: IDENTITY.slice(),
    alive: true,
    owned: world.plate.map((q) => (q === i ? 1 : 0)),
    crust: world.crust.slice(),
    thickness: world.thicknessKm.slice(),
    born: born.slice(),
    volcanic: world.volcanic.slice(),
  }))
  return {
    grid,
    radiusKm: world.radiusKm,
    waterPct: params.waterPct,
    // The tallest volcanoes stand ~9 km above the sea floor on Earth (Mauna
    // Loa) and ~22 km on Mars (Olympus Mons, 38% of the gravity): height goes
    // about as 1/g. As a cell's average, ~6 km on Earth.
    volcanoCap: VOLCANO_CAP_M * lightness,
    // A stagnant lid, like Mars's, is thick enough to hold up an Olympus Mons.
    hotspotCap: [CRUST.oceanic, CRUST.continental].map(
      (c) => (derived.tectonics === 'plates' ? HOTSPOT_CAP_M[c] : VOLCANO_CAP_M) * lightness,
    ),
    hotspotRate: {
      [CRUST.oceanic]: hotspotRate(grid, world.radiusKm, derived.gravity, SEAWATER),
      [CRUST.continental]: hotspotRate(grid, world.radiusKm, derived.gravity, 0),
    },
    swell: swellField(grid, world.radiusKm, hotspots),
    plates,
    plate: world.plate.slice(),
    ref: Int32Array.from({ length: grid.count }, (_, i) => i),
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
    provinces: rockProvinces(params.seed),
    time: 0,
    // A stagnant lid is one shell: it never rifts.
    nextRift: derived.tectonics === 'plates' ? randomBetween(random, 60, 140) : Infinity,
    targetPlates: world.plates.length,
    targetContinental: world.crust.reduce((sum, c) => sum + c, 0),
    nextFounder: 0,
    stagnant: derived.tectonics === 'stagnant-lid',
  }
}

/**
 * A typical hotspot's output (km³ a year) as height over its cell and, at
 * HOTSPOT_SPREAD, its six neighbours, m per million years: ~0.8 km per Myr
 * of rock on an Earth-sized planet's 110 km cells, of which about 0.3 is left
 * standing (`standingShare`).
 */
function hotspotRate(grid: Grid, radiusKm: number, gravity: number, above: number): number {
  const cellKm2 = (4 * Math.PI * radiusKm ** 2) / grid.count
  const km3PerMyr = HOTSPOT_KM3_PER_YEAR * 1e6
  const rock = (km3PerMyr / (cellKm2 * (1 + 6 * HOTSPOT_SPREAD))) * 1000
  return rock * standingShare(grid.spacing * radiusKm, gravity, above)
}

/**
 * How much of a volcanic chain's rock stands above the old surface, at its
 * crest, once the plate has bent under it and the moat has filled: the flexure
 * of an elastic plate under a line load (Turcotte & Schubert, Geodynamics,
 * ch. 3), summed over the wavelengths of a Gaussian ridge as wide as a hotspot
 * spreads its lava here: ~0.3 under water on 110 km cells. `above` is the
 * density of what lies over it, water or air (0). Hawaii's own figures give
 * about a third: 0.2 km³ a year on a plate moving 10 cm a year is ~10 km of
 * rock along the crest, of which HOTSPOT_CAP_M stands.
 */
function standingShare(cellKm: number, gravity: number, above: number): number {
  const rigidity = (YOUNG * (ELASTIC_KM * 1000) ** 3) / (12 * (1 - POISSON ** 2))
  // The spread across the chain: rows of cells each side, and the cells' own width.
  const rows = (2 * 2 * HOTSPOT_SPREAD * 0.75) / (1 + 6 * HOTSPOT_SPREAD)
  const sigma = Math.sqrt(rows + 1 / 12) * cellKm * 1000
  let standing = 0
  let total = 0
  for (let u = 0; u < 6; u += 0.05) {
    const weight = Math.exp((-u * u) / 2)
    const stiffness = (rigidity * (u / sigma) ** 4) / gravity
    const sunk = (VOLCANIC_ROCK - above) / (MANTLE - above + stiffness)
    standing += weight * (1 - sunk)
    total += weight
  }
  return standing / total
}

/** The hotspots' swells: SWELL_M high over each plume, falling off over SWELL_KM. */
function swellField(grid: Grid, radiusKm: number, hotspots: number[]): Float32Array {
  const { xyz, count } = grid
  const swell = new Float32Array(count)
  for (const h of hotspots) {
    for (let c = 0; c < count; c++) {
      const dot =
        xyz[3 * c] * xyz[3 * h] + xyz[3 * c + 1] * xyz[3 * h + 1] + xyz[3 * c + 2] * xyz[3 * h + 2]
      const km = Math.acos(Math.min(1, dot)) * radiusKm
      if (km < 4 * SWELL_KM) swell[c] += SWELL_M * Math.exp(-((km / SWELL_KM) ** 2))
    }
  }
  return swell
}

/**
 * Mapping one grid onto a rotated copy of itself skips about a quarter of
 * the cells, so a plate's own frame gets holes where it gained crust cell by
 * cell (new crust claims its whole footprint, see `claimFootprint`, so
 * few are left). A cell with the plate's crust nearly all around it (5 of
 * its 6 neighbours) is such a hole, not a gap between plates: it takes the
 * crust most of them have. Returns whether `r` is (now) the plate's.
 */
function ownOrFill(grid: Grid, plate: SimPlate, r: number): boolean {
  if (plate.owned[r]) return true
  let owned = 0
  let continental = 0
  for (let k = grid.offsets[r]; k < grid.offsets[r + 1]; k++) {
    const n = grid.neighbors[k]
    if (plate.owned[n]) {
      owned++
      continental += plate.crust[n]
    }
  }
  if (owned < 5) return false
  // Take the crust most of its neighbours have.
  const type = continental * 2 > owned ? CRUST.continental : CRUST.oceanic
  let donor = -1
  for (let k = grid.offsets[r]; k < grid.offsets[r + 1] && donor < 0; k++) {
    const n = grid.neighbors[k]
    if (plate.owned[n] && plate.crust[n] === type) donor = n
  }
  plate.owned[r] = 1
  plate.crust[r] = plate.crust[donor]
  plate.thickness[r] = plate.thickness[donor]
  plate.born[r] = plate.born[donor]
  plate.volcanic[r] = plate.volcanic[donor]
  return true
}

/**
 * New crust made for world cell `c` at plate-frame cell `r` also goes to
 * r's unclaimed neighbours that sit at the same world cell, which a
 * one-to-one lookup would otherwise skip and leave as holes.
 */
function claimFootprint(grid: Grid, plate: SimPlate, r: number, c: number) {
  for (let k = grid.offsets[r]; k < grid.offsets[r + 1]; k++) {
    const n = grid.neighbors[k]
    if (plate.owned[n] || worldCell(grid, plate.frame, n, c) !== c) continue
    plate.owned[n] = 1
    plate.crust[n] = plate.crust[r]
    plate.thickness[n] = plate.thickness[r]
    plate.born[n] = plate.born[r]
    plate.volcanic[n] = plate.volcanic[r]
  }
}

/** How well crust floats: continents above any ocean floor, young floor above old. */
function buoyancy(p: SimPlate, r: number, now: number): number {
  return p.crust[r] === CRUST.continental ? 1000 + p.thickness[r] : 500 - (now - p.born[r])
}

/** Moves the plates on by `dt` million years. */
export function step(sim: Sim, dt = STEP_MYR): void {
  const { grid, plates } = sim
  const { offsets, neighbors, count } = grid
  const now = sim.time + dt

  // Turn each plate about its Euler pole.
  const turn = plates.map((p) => axisAngle(p.w, length(p.w) * dt))
  plates.forEach((p, i) => {
    if (p.alive) p.frame = multiply(turn[i], p.frame)
  })

  // Which plates' crust can reach each cell: push every cell along its
  // plate's turn (a fast plate's leading edge moves several cells a step).
  const reach = new Uint32Array(count)
  // And where in that plate's frame the crust pushed there came from, as a
  // starting point for looking it up (one plate per cell is enough).
  const reachPlate = new Uint8Array(count).fill(255)
  const reachRef = new Int32Array(count)
  for (let s = 0; s < count; s++) {
    const p = sim.plate[s]
    const d = worldCell(grid, turn[p], s, s)
    reach[d] |= 1 << p
    reachPlate[d] = p
    reachRef[d] = sim.ref[s]
  }

  // How many cells each one is from where plates converge. Crust pushed under a
  // neighbour lands that far past the boundary in one step, or further.
  const fromTrench = new Int32Array(count).fill(-1)
  const spread: number[] = []
  for (let c = 0; c < count; c++) {
    if (sim.boundary[c] !== BOUNDARY.convergent) continue
    fromTrench[c] = 0
    spread.push(c)
  }
  for (let i = 0; i < spread.length; i++) {
    for (let k = offsets[spread[i]]; k < offsets[spread[i] + 1]; k++) {
      const n = neighbors[k]
      if (fromTrench[n] >= 0) continue
      fromTrench[n] = fromTrench[spread[i]] + 1
      spread.push(n)
    }
  }
  const cellArea = (4 * Math.PI * sim.radiusKm ** 2) / count
  /** Cells two plates can have moved past each other in this step. */
  const passed = (p: number, q: number) => {
    const w = plates[p].w.map((v, i) => v - plates[q].w[i])
    return Math.round((length(w) * sim.radiusKm * dt) / (grid.spacing * sim.radiusKm))
  }

  const plate = new Uint8Array(count)
  const ref = new Int32Array(count)
  /** New ocean floor where plates part: a continent split here keeps thinned margins. */
  const opened: number[] = []
  const claimPlate: number[] = []
  const claimCell: number[] = []

  for (let c = 0; c < count; c++) {
    let mask = reach[c] | (1 << sim.plate[c])
    for (let k = offsets[c]; k < offsets[c + 1]; k++) mask |= reach[neighbors[k]]
    claimPlate.length = 0
    claimCell.length = 0
    for (let p = 0; mask; p++, mask >>>= 1) {
      if (!(mask & 1) || !plates[p].alive) continue
      // Start the lookup from where a neighbour just found this plate, or else
      // from where this cell or a neighbour had it before the step.
      let hint = -1
      for (let k = offsets[c]; hint < 0 && k < offsets[c + 1]; k++) {
        const n = neighbors[k]
        if (n < c && plate[n] === p) hint = ref[n]
      }
      if (hint < 0) hint = reachPlate[c] === p ? reachRef[c] : sim.plate[c] === p ? sim.ref[c] : -1
      for (let k = offsets[c]; hint < 0 && k < offsets[c + 1]; k++) {
        const n = neighbors[k]
        if (sim.plate[n] === p) hint = sim.ref[n]
        else if (reachPlate[n] === p) hint = reachRef[n]
      }
      const r = frameCell(grid, plates[p].frame, c, hint)
      if (ownOrFill(grid, plates[p], r)) {
        claimPlate.push(p)
        claimCell.push(r)
      }
    }

    if (!claimPlate.length) {
      // The plates have parted here: new ocean floor wells up, on the plate
      // that was here (or, if it has gone, one next door).
      let p = sim.plate[c]
      if (!plates[p].alive) p = plates.findIndex((q) => q.alive)
      const owner = plates[p]
      const r = frameCell(grid, owner.frame, c, sim.plate[c] === p ? sim.ref[c] : -1)
      owner.owned[r] = 1
      owner.crust[r] = CRUST.oceanic
      owner.thickness[r] = OCEANIC_KM
      owner.born[r] = now
      owner.volcanic[r] = 0
      claimFootprint(grid, owner, r, c)
      plate[c] = p
      ref[c] = r
      opened.push(c)
      continue
    }

    // The most buoyant crust stays on top.
    let best = 0
    for (let i = 1; i < claimPlate.length; i++) {
      if (
        buoyancy(plates[claimPlate[i]], claimCell[i], now) >
        buoyancy(plates[claimPlate[best]], claimCell[best], now)
      ) {
        best = i
      }
    }
    const p = claimPlate[best]
    const r = claimCell[best]
    const top = plates[p]
    plate[c] = p
    ref[c] = r
    // Only where plates were converging does the crust underneath go down;
    // elsewhere two plates overlap only by rounding, and both keep their crust.
    let sank = false
    for (let i = 0; i < claimPlate.length; i++) {
      if (i === best) continue
      const q = claimPlate[i]
      if (fromTrench[c] < 0 || fromTrench[c] > passed(p, q)) continue
      const under = plates[q]
      const rq = claimCell[i]
      if (under.crust[rq] === CRUST.oceanic) {
        sank = true
      } else if (top.crust[r] === CRUST.continental) {
        // Continents collide: neither sinks, so the crust stacks up into
        // mountains (whatever passes the ceiling founders into the mantle).
        top.thickness[r] = Math.min(MAX_THICKNESS_KM, top.thickness[r] + under.thickness[rq])
        const key = Math.min(p, q) * 64 + Math.max(p, q)
        sim.collisions.set(key, (sim.collisions.get(key) ?? 0) + cellArea * dt)
      }
      under.owned[rq] = 0
    }
    if (sank) {
      // A slab sinking beneath this plate melts and feeds volcanoes above it.
      if (top.crust[r] === CRUST.continental) top.thickness[r] += ARC_KM_PER_MYR * dt
      else top.volcanic[r] += ARC_M_PER_MYR * dt
    }
  }

  // A lone cell of one plate inside another is a rounding artefact (real
  // plates have no one-cell enclaves): it joins the plate all around it,
  // if that plate has crust there.
  for (let c = 0; c < count; c++) {
    const around = plate[neighbors[offsets[c]]]
    if (around === plate[c]) continue
    let enclosed = true
    for (let k = offsets[c] + 1; enclosed && k < offsets[c + 1]; k++) {
      enclosed = plate[neighbors[k]] === around
    }
    if (!enclosed || !plates[around].alive) continue
    const r = frameCell(grid, plates[around].frame, c, ref[neighbors[offsets[c]]])
    if (ownOrFill(grid, plates[around], r)) {
      plate[c] = around
      ref[c] = r
    }
  }

  // Continental crust beside the new floor was stretched as it broke apart.
  // (Only where the plates were parting: elsewhere a gap is just rounding.)
  const parting = (c: number) => {
    if (sim.boundary[c] === BOUNDARY.divergent) return true
    for (let k = offsets[c]; k < offsets[c + 1]; k++) {
      if (sim.boundary[neighbors[k]] === BOUNDARY.divergent) return true
    }
    return false
  }
  thinMargins(
    grid,
    sim.radiusKm,
    opened.filter(parting),
    (n) => plates[plate[n]].crust[ref[n]] === CRUST.continental,
    (n, km) => {
      const thickness = plates[plate[n]].thickness
      thickness[ref[n]] = Math.min(thickness[ref[n]], km)
    },
  )

  // Hotspots build volcanoes on whatever passes over them.
  const erupt = (c: number, share: number) => {
    const { volcanic, crust } = plates[plate[c]]
    const r = ref[c]
    const grown = volcanic[r] + share * sim.hotspotRate[crust[r]] * dt
    // Never lowering what an island arc built higher.
    volcanic[r] = Math.max(volcanic[r], Math.min(sim.hotspotCap[crust[r]], grown))
  }
  for (const h of sim.hotspots) {
    // What erupted earlier in the step has ridden on since, so a fast plate
    // gets a chain of volcanoes and not one big one every few cells.
    const { w } = plates[plate[h]]
    for (let i = 0; i < ERUPTIONS; i++) {
      const since = ((i + 0.5) / ERUPTIONS) * dt
      const carried = worldCell(grid, axisAngle(w, length(w) * since), h, h)
      const c = plate[carried] === plate[h] ? carried : h
      erupt(c, 1 / ERUPTIONS)
      for (let k = offsets[c]; k < offsets[c + 1]; k++) {
        erupt(neighbors[k], HOTSPOT_SPREAD / ERUPTIONS)
      }
    }
  }

  // Volcanoes sink and wear away on every plate.
  const volcanoFade = Math.exp(-dt / VOLCANO_DECAY_MYR)
  for (const p of plates) {
    if (!p.alive) continue
    for (let r = 0; r < count; r++) {
      if (p.owned[r]) p.volcanic[r] = Math.min(sim.volcanoCap, p.volcanic[r] * volcanoFade)
    }
  }

  sim.plate = plate
  sim.ref = ref
  sim.time = now
  keepPlatesWhole(sim)
  dropHidden(sim)
  readWorld(sim)
  spreadMountains(sim, dt)
  wearDown(sim, dt)
  accrete(sim)
  retireVanishedPlates(sim)
  fusePlates(sim, dt)
  startSubduction(sim)
  // Big plates break up as others are consumed or welded, which keeps Earth's
  // mix of plate sizes steady (Bird 2003; Morra et al. 2013): while there are
  // fewer plates than at the start, one rifts every step; otherwise now and then.
  const alive = bigPlates(sim)
  const due = sim.time >= sim.nextRift
  if (!sim.stagnant && (alive < sim.targetPlates || (due && alive < 1.5 * sim.targetPlates))) {
    rift(sim)
  }
  if (due) sim.nextRift = sim.time + randomBetween(sim.random, 80, 160)
  const classified = classifyBoundaries(
    grid,
    plates.map((p) => toPlate(p)),
    sim.plate,
    sim.radiusKm,
  )
  sim.boundary = classified.boundary
  sim.convergence = classified.convergence
  drivePlates(sim, dt)
}

/**
 * A plate is one rigid piece. A part cut off from the rest, by a trench or a
 * collision, can't go on turning about its old pole: if it is big it is a
 * plate of its own, and if not it welds to the plate it borders most, as
 * terranes do.
 */
function keepPlatesWhole(sim: Sim) {
  const { grid, plates, plate, ref } = sim
  const { offsets, neighbors, count } = grid
  const piece = new Int32Array(count).fill(-1)
  const pieces: number[][] = []
  for (let s = 0; s < count; s++) {
    if (piece[s] >= 0) continue
    const cells = [s]
    piece[s] = pieces.length
    for (let i = 0; i < cells.length; i++) {
      for (let k = offsets[cells[i]]; k < offsets[cells[i] + 1]; k++) {
        const n = neighbors[k]
        if (piece[n] >= 0 || plate[n] !== plate[s]) continue
        piece[n] = pieces.length
        cells.push(n)
      }
    }
    pieces.push(cells)
  }
  const main = new Map<number, number[]>()
  for (const cells of pieces) {
    const p = plate[cells[0]]
    if (cells.length > (main.get(p)?.length ?? 0)) main.set(p, cells)
  }
  // Smallest first, so that bits of a broken-up plate gather onto bigger ones.
  const cutOff = pieces.filter((cells) => main.get(plate[cells[0]]) !== cells)
  cutOff.sort((x, y) => x.length - y.length || x[0] - y[0])
  for (const cells of cutOff) {
    const p = plate[cells[0]]
    let to = -1
    if (cells.length >= OWN_PLATE * count) {
      let slot = plates.findIndex((q) => !q.alive)
      if (slot >= 0 || plates.length < MAX_PLATES) {
        const from = plates[p]
        const own: SimPlate = {
          w: [...from.w],
          frame: from.frame.slice(),
          alive: true,
          owned: new Uint8Array(count),
          crust: from.crust.slice(),
          thickness: from.thickness.slice(),
          born: from.born.slice(),
          volcanic: from.volcanic.slice(),
        }
        if (slot < 0) slot = plates.push(own) - 1
        else plates[slot] = own
        for (const c of cells) {
          own.owned[ref[c]] = 1
          from.owned[ref[c]] = 0
          claimFootprint(grid, own, ref[c], c)
          plate[c] = slot
        }
        continue
      }
    }
    const border = new Map<number, number>()
    for (const c of cells) {
      for (let k = offsets[c]; k < offsets[c + 1]; k++) {
        const q = plate[neighbors[k]]
        if (q !== p) border.set(q, (border.get(q) ?? 0) + 1)
      }
    }
    for (const [q, n] of border) if (to < 0 || n > border.get(to)!) to = q
    if (to < 0) continue
    const from = plates[p]
    const into = plates[to]
    for (const c of cells) {
      const a = ref[c]
      const b = frameCell(grid, into.frame, c, -1)
      into.owned[b] = 1
      into.crust[b] = from.crust[a]
      into.thickness[b] = from.thickness[a]
      into.born[b] = from.born[a]
      into.volcanic[b] = from.volcanic[a]
      from.owned[a] = 0
      claimFootprint(grid, into, b, c)
      plate[c] = to
      ref[c] = b
    }
  }
}

/**
 * Crust more than a cell inside another plate is under it, not on the map.
 * Ocean floor there has sunk, so it can't come back as old floor, or be where
 * a rift or a trench starts. Continental crust can't sink: it thickens the
 * continent above it. (Within a cell of its own plate, crust is only hidden by
 * rounding.)
 */
function dropHidden(sim: Sim) {
  const { grid, plates, plate, ref } = sim
  const { offsets, neighbors, count } = grid
  /** Per plate, where each of its frame's cells is in the world now (−1 until known). */
  const at = plates.map(() => new Int32Array(count).fill(-1))
  for (let c = 0; c < count; c++) at[plate[c]][ref[c]] = c
  plates.forEach((p, i) => {
    if (!p.alive) return
    for (let r = 0; r < count; r++) {
      if (!p.owned[r] || at[i][r] >= 0) continue
      // Start the lookup from where a neighbour is.
      let hint = -1
      for (let k = offsets[r]; hint < 0 && k < offsets[r + 1]; k++) hint = at[i][neighbors[k]]
      const c = worldCell(grid, p.frame, r, hint)
      at[i][r] = c
      let near = plate[c] === i
      for (let k = offsets[c]; !near && k < offsets[c + 1]; k++) near = plate[neighbors[k]] === i
      if (near) continue
      const over = plates[plate[c]]
      const top = ref[c]
      if (p.crust[r] === CRUST.continental) {
        if (over.crust[top] !== CRUST.continental) continue
        over.thickness[top] = Math.min(MAX_THICKNESS_KM, over.thickness[top] + p.thickness[r])
      }
      p.owned[r] = 0
    }
  })
}

/** Fills the world's per-cell view from each cell's plate and plate-frame cell. */
function readWorld(sim: Sim) {
  const count = sim.plate.length
  const crust = new Uint8Array(count)
  const thicknessKm = new Float32Array(count)
  const ageMyr = new Float32Array(count)
  const volcanic = new Float32Array(count)
  for (let c = 0; c < count; c++) {
    const p = sim.plates[sim.plate[c]]
    const r = sim.ref[c]
    crust[c] = p.crust[r]
    thicknessKm[c] = p.thickness[r]
    ageMyr[c] = sim.time - p.born[r]
    volcanic[c] = p.volcanic[r]
  }
  sim.crust = crust
  sim.thicknessKm = thicknessKm
  sim.ageMyr = ageMyr
  sim.volcanic = volcanic
}

/**
 * How fast thickened crust spreads sideways, km² per Myr (a diffusivity, so
 * the same on any grid or planet). Tuned: thickness spreads about 120 km in
 * 50 Myr (√(2Dt)).
 */
const SPREAD_KM2_PER_MYR = 140

/**
 * Thickened crust spreads sideways under its own weight (gravitational
 * collapse), so mountain belts widen rather than stand one cell wide.
 */
function spreadMountains(sim: Sim, dt: number) {
  const { offsets, neighbors, count } = sim.grid
  const rate = Math.min(0.5, (SPREAD_KM2_PER_MYR * dt) / (sim.grid.spacing * sim.radiusKm) ** 2)
  const change = new Float32Array(count)
  for (let c = 0; c < count; c++) {
    if (sim.crust[c] !== CRUST.continental) continue
    let sum = 0
    let n = 0
    for (let k = offsets[c]; k < offsets[c + 1]; k++) {
      const nb = neighbors[k]
      if (sim.crust[nb] === CRUST.continental) {
        sum += sim.thicknessKm[nb]
        n++
      }
    }
    if (n) change[c] = rate * (sum / n - sim.thicknessKm[c])
  }
  for (let c = 0; c < count; c++) {
    if (!change[c]) continue
    sim.thicknessKm[c] += change[c]
    sim.plates[sim.plate[c]].thickness[sim.ref[c]] = sim.thicknessKm[c]
  }
}

/** How readily each cell's rock wears away: its lithology factor (0 on ocean floor). */
function rocks(sim: Sim): Float32Array {
  const rock = new Float32Array(sim.crust.length)
  for (let c = 0; c < rock.length; c++) {
    if (sim.crust[c] !== CRUST.continental) continue
    rock[c] = rockFactor(sim.provinces, sim.time - sim.ageMyr[c], sim.volcanic[c])
  }
  return rock
}

/** Rivers wear the continents down and lay what they carry in basins and on the shelves. */
function wearDown(sim: Sim, dt: number) {
  const elevation = surfaceHeights(sim, sim.waterPct, sim.swell)
  const rock = rocks(sim)
  for (let c = 0; c < rock.length; c++) rock[c] /= MEAN_ROCK
  const { eroded, deposited } = erode(sim.grid, elevation, sim.crust, sim.radiusKm, dt, rock)
  for (let c = 0; c < sim.crust.length; c++) {
    const change = (deposited[c] - eroded[c]) / 1000
    if (!change) continue
    sim.thicknessKm[c] += change
    sim.plates[sim.plate[c]].thickness[sim.ref[c]] = sim.thicknessKm[c]
  }
}

/**
 * Most of the surface accretion may add in one step. Continental crust is
 * held near a steady amount, as Armstrong (1981) argued it has been since
 * the Archean: growth at arcs balances what collisions and erosion recycle.
 */
const MAX_ACCRETION_SHARE = 0.01

/**
 * Gives back continental crust lost this step: ocean cells next to a
 * continent on the same plate become continental: floor trapped inside
 * continents first, then island arcs and subduction margins (that's where
 * terranes weld on), then the quietest coasts.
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
  const trapped = trappedFloor(sim)
  for (let c = 0; c < count; c++) {
    if (sim.crust[c] !== CRUST.oceanic) continue
    let touches = false
    for (let k = offsets[c]; k < offsets[c + 1] && !touches; k++) {
      const n = neighbors[k]
      touches = sim.crust[n] === CRUST.continental && sim.plate[n] === sim.plate[c]
    }
    if (!touches) continue
    coast.push(c)
    score[c] =
      sim.volcanic[c] +
      (sim.boundary[c] === BOUNDARY.convergent ? 5000 : 0) +
      (trapped[c] ? TRAPPED_FIRST : 0)
  }
  coast.sort((a, b) => score[b] - score[a] || a - b)
  const [edge] = marginProfile(sim.grid.spacing * sim.radiusKm)
  for (const c of coast.slice(0, deficit)) {
    const p = sim.plates[sim.plate[c]]
    const r = sim.ref[c]
    // New crust: an arc's volcanic roots, or at a quiet coast, the outer
    // edge of its margin (where it would otherwise raise a rim around it).
    const thickness = score[c] > 0 ? CONTINENTAL_KM - 3 : edge
    p.crust[r] = sim.crust[c] = CRUST.continental
    p.thickness[r] = sim.thicknessKm[c] = thickness
    p.born[r] = sim.time
    sim.ageMyr[c] = 0
    for (let k = sim.grid.offsets[r]; k < sim.grid.offsets[r + 1]; k++) {
      const n = sim.grid.neighbors[k]
      if (p.owned[n] && p.crust[n] === CRUST.oceanic && worldCell(sim.grid, p.frame, n, c) === c) {
        p.crust[n] = CRUST.continental
        p.thickness[n] = thickness
        p.born[n] = sim.time
      }
    }
  }
}

/**
 * A piece of ocean floor smaller than this share of the surface, with
 * continent all round it, is trapped: it turns to continent before any arc or
 * coast does. A simplification, standing in for the last of an ocean being
 * squeezed and filled as the continents around it close; tuned.
 */
const TRAPPED_SHARE = 0.01
/** Puts trapped floor ahead of any arc, whose score is its volcanoes' height in metres. */
const TRAPPED_FIRST = 1e6

/** The cells of ocean floor cut off from the rest by continental crust (1 for each). */
function trappedFloor(sim: Sim): Uint8Array {
  const { offsets, neighbors, count } = sim.grid
  const trapped = new Uint8Array(count)
  const seen = new Uint8Array(count)
  for (let s = 0; s < count; s++) {
    if (seen[s] || sim.crust[s] !== CRUST.oceanic) continue
    const cells = [s]
    seen[s] = 1
    for (let i = 0; i < cells.length; i++) {
      for (let k = offsets[cells[i]]; k < offsets[cells[i] + 1]; k++) {
        const n = neighbors[k]
        if (seen[n] || sim.crust[n] !== CRUST.oceanic) continue
        seen[n] = 1
        cells.push(n)
      }
    }
    if (cells.length < TRAPPED_SHARE * count) for (const c of cells) trapped[c] = 1
  }
  return trapped
}

/** Cells per plate in the world now. */
function areas(sim: Sim): number[] {
  const area = new Array<number>(sim.plates.length).fill(0)
  for (const p of sim.plate) area[p]++
  return area
}

/**
 * What moves the plates. Slab pull dominates (Forsyth & Uyeda 1975; Conrad
 * & Lithgow-Bertelloni 2002): ocean floor sinking at a trench drags its
 * plate towards the trench, harder the older and thicker the slab
 * (lithosphere thickens as √age). Colliding continents push back on each
 * other. Each plate turns as the sum of these torques over its area, as if
 * dragged at its base, so plates with no slabs come almost to rest (as
 * Africa nearly has), and motions change over ~DRIVE_RESPONSE_MYR.
 */
function drivePlates(sim: Sim, dt: number) {
  const { grid, plates } = sim
  const { xyz, offsets, neighbors, count } = grid
  const torque = plates.map(() => [0, 0, 0])
  const area = areas(sim)
  const now = sim.time
  for (let c = 0; c < count; c++) {
    if (sim.boundary[c] !== BOUNDARY.convergent) continue
    const p = sim.plate[c]
    const mine = buoyancy(plates[p], sim.ref[c], now)
    for (let k = offsets[c]; k < offsets[c + 1]; k++) {
      const n = neighbors[k]
      if (sim.plate[n] === p) continue
      const theirs = buoyancy(plates[sim.plate[n]], sim.ref[n], now)
      let force = 0
      if (sim.crust[c] === CRUST.oceanic && theirs > mine) {
        // This plate's floor sinks under its neighbour: pulled towards it.
        force = Math.sqrt(Math.min(200, Math.max(1, sim.ageMyr[c])) / 100)
      } else if (sim.crust[c] === CRUST.continental && sim.crust[n] === CRUST.continental) {
        // Continents collide: pushed back, as hard as a 100 Myr-old slab pulls.
        force = -1
      }
      if (!force) continue
      // Towards the neighbour, along the surface.
      const x = xyz[3 * c]
      const y = xyz[3 * c + 1]
      const z = xyz[3 * c + 2]
      let dx = xyz[3 * n] - x
      let dy = xyz[3 * n + 1] - y
      let dz = xyz[3 * n + 2] - z
      const along = dx * x + dy * y + dz * z
      dx -= along * x
      dy -= along * y
      dz -= along * z
      const len = Math.hypot(dx, dy, dz) || 1
      const t = cross([x, y, z], [dx / len, dy / len, dz / len])
      for (let i = 0; i < 3; i++) torque[p][i] += force * t[i]
      break
    }
  }
  // Rotation per plate: torque over area (basal drag), then scaled so the
  // average speed over the surface is MEAN_SPEED.
  const target = plates.map((pl, i) =>
    pl.alive && area[i] ? torque[i].map((v) => v / area[i]) : [0, 0, 0],
  )
  const rms = rmsSpeed(sim, target)
  if (!rms) return
  const scale = MEAN_SPEED / rms
  const ease = 1 - Math.exp(-dt / DRIVE_RESPONSE_MYR)
  plates.forEach((pl, i) => {
    if (!pl.alive) return
    for (let j = 0; j < 3; j++) pl.w[j] += (target[i][j] * scale - pl.w[j]) * ease
  })
  // Easing between two motions that point different ways gives a slower one,
  // so the pace is set again on the motions the plates end up with.
  const pace =
    MEAN_SPEED /
    rmsSpeed(
      sim,
      plates.map((pl) => pl.w),
    )
  plates.forEach((pl) => {
    if (!pl.alive) return
    const k = Math.min(pace, MAX_SPEED / (length(pl.w) * sim.radiusKm || 1))
    for (let j = 0; j < 3; j++) pl.w[j] *= k
  })
}

/** The surface's root-mean-square speed if its plates turned as `w`, km/Myr. */
function rmsSpeed(sim: Sim, w: ArrayLike<number>[]): number {
  const { xyz, count } = sim.grid
  let sum = 0
  for (let c = 0; c < count; c++) {
    const [a, b, d] = [w[sim.plate[c]][0], w[sim.plate[c]][1], w[sim.plate[c]][2]]
    const x = xyz[3 * c]
    const y = xyz[3 * c + 1]
    const z = xyz[3 * c + 2]
    sum += (b * z - d * y) ** 2 + (d * x - a * z) ** 2 + (a * y - b * x) ** 2
  }
  return Math.sqrt(sum / count) * sim.radiusKm
}

/** Plates big enough to count towards the number the player picked. */
function bigPlates(sim: Sim): number {
  return areas(sim).filter((a) => a >= OWN_PLATE * sim.grid.count).length
}

/** A plate with nothing left on show (all sunk or overridden) is gone. */
function retireVanishedPlates(sim: Sim) {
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
 * brief touch never adds up. The smaller plate's crust moves into the larger
 * one's frame.
 */
function fusePlates(sim: Sim, dt: number) {
  const fade = Math.exp(-dt / COLLISION_MEMORY_MYR)
  const { grid } = sim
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
    const into = sim.plates[big]
    const from = sim.plates[small]
    const total = area[big] + area[small]
    into.w = [0, 1, 2].map((i) => (into.w[i] * area[big] + from.w[i] * area[small]) / total) as [
      number,
      number,
      number,
    ]
    // Each cell of the larger plate's frame that the smaller one's crust is at or
    // beside, and that isn't the larger one's own yet, takes that crust if it
    // falls on any. (Mapping this way round leaves no holes.)
    const toSmall = multiply(transpose(from.frame), into.frame)
    const toBig = transpose(toSmall)
    const { offsets, neighbors, count } = grid
    const at = new Int32Array(count).fill(-1)
    const done = new Uint8Array(count)
    const take = (rb: number, near: number) => {
      if (done[rb] || into.owned[rb]) return
      done[rb] = 1
      const r = worldCell(grid, toSmall, rb, near)
      if (!from.owned[r]) return
      into.owned[rb] = 1
      into.crust[rb] = from.crust[r]
      into.thickness[rb] = from.thickness[r]
      into.born[rb] = from.born[r]
      into.volcanic[rb] = from.volcanic[r]
    }
    for (let r = 0; r < count; r++) {
      if (!from.owned[r]) continue
      // Start the lookup from where a neighbour was found (a walk of a step or two).
      let hint = -1
      for (let k = offsets[r]; hint < 0 && k < offsets[r + 1]; k++) hint = at[neighbors[k]]
      const rb = worldCell(grid, toBig, r, hint)
      at[r] = rb
      take(rb, r)
      for (let k = offsets[rb]; k < offsets[rb + 1]; k++) take(neighbors[k], r)
    }
    from.alive = false
    for (let c = 0; c < sim.plate.length; c++) {
      if (sim.plate[c] !== small) continue
      sim.plate[c] = big
      sim.ref[c] = frameCell(grid, into.frame, c, at[sim.ref[c]])
    }
  }
}

function transpose(m: Mat3): Mat3 {
  return Float64Array.of(m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8])
}

/**
 * Where a plate's ocean floor has grown old and dense along its own
 * continent (a passive margin, like the Atlantic coasts), a stretch of the
 * margin breaks, starting from its oldest floor: the floor in front of it
 * becomes a plate of its own, set moving towards the continent, so it starts
 * to sink beneath it and slab pull takes over. The rest of the plate,
 * including the floor off the continent's other coasts, stays whole, and
 * smaller pieces of continent go with the side that reaches them. At most
 * one margin breaks per step.
 */
function startSubduction(sim: Sim) {
  const { grid, plates } = sim
  const alive = bigPlates(sim)
  if (sim.stagnant || sim.time < sim.nextFounder || alive >= 1.5 * sim.targetPlates) return
  let slot = plates.findIndex((p) => !p.alive)
  if (slot < 0 && plates.length >= MAX_PLATES) return
  const { xyz, offsets, neighbors, count } = grid
  const cellKm = grid.spacing * sim.radiusKm

  // The stretch of margin with the oldest floor, so the densest, among those
  // long enough, in its plate's own frame.
  let found: { plate: SimPlate; stretch: number[]; land: Int32Array; continent: number } | null =
    null
  let oldest = 0
  for (const p of plates) {
    if (!p.alive) continue
    const { land, sizes } = continentsOf(grid, p)
    /** The big continent a margin cell of old floor lies beside, or −1. */
    const beside = (r: number) => {
      if (!p.owned[r] || p.crust[r] !== CRUST.oceanic || sim.time - p.born[r] < FOUNDER_AGE) {
        return -1
      }
      for (let k = offsets[r]; k < offsets[r + 1]; k++) {
        const id = land[neighbors[k]]
        if (id >= 0 && sizes[id] >= FOUNDER_CONTINENT * count) return id
      }
      return -1
    }
    const margin = new Map<number, number>()
    for (let r = 0; r < count; r++) {
      const id = beside(r)
      if (id >= 0) margin.set(r, id)
    }
    const oldestFirst = [...margin.keys()].sort((x, y) => p.born[x] - p.born[y] || x - y)
    const taken = new Set<number>()
    for (const seed of oldestFirst) {
      if (taken.has(seed)) continue
      const continent = margin.get(seed)!
      const stretch = [seed]
      taken.add(seed)
      for (let i = 0; i < stretch.length && stretch.length * cellKm < FOUNDER_KM[1]; i++) {
        for (let k = offsets[stretch[i]]; k < offsets[stretch[i] + 1]; k++) {
          const n = neighbors[k]
          if (taken.has(n) || margin.get(n) !== continent) continue
          taken.add(n)
          stretch.push(n)
        }
      }
      if (stretch.length * cellKm < FOUNDER_KM[0]) continue
      const age = sim.time - stretch.reduce((sum, r) => sum + p.born[r], 0) / stretch.length
      if (age > oldest) {
        oldest = age
        found = { plate: p, stretch, land, continent }
      }
    }
  }
  if (!found) return

  // The plate's cells go to whichever reaches them first over noisy ground,
  // the continent or the breaking floor, so the new plate's other edges
  // wander out to sea from the ends of the stretch.
  const { plate: old, stretch, land, continent } = found
  const side = new Int8Array(count)
  const heap = new Heap()
  for (const r of stretch) heap.push(0, r * 2 + 1)
  for (let r = 0; r < count; r++) if (land[r] === continent) heap.push(0, r * 2)
  const take = (r: number, cost: number, floor: number) => {
    side[r] = floor ? 1 : -1
    for (let k = offsets[r]; k < offsets[r + 1]; k++) {
      const n = neighbors[k]
      if (!old.owned[n] || side[n]) continue
      const rough =
        1 + 0.9 * fbm(sim.riftNoise, 3 * xyz[3 * n], 3 * xyz[3 * n + 1], 3 * xyz[3 * n + 2], 3)
      heap.push(cost + Math.max(0.1, rough), n * 2 + floor)
    }
  }
  const whole = new Map<number, number[]>()
  land.forEach((id, r) => {
    if (id >= 0 && id !== continent) whole.set(id, [...(whole.get(id) ?? []), r])
  })
  while (heap.size) {
    const [cost, packed] = heap.pop()
    const r = packed >> 1
    if (side[r]) continue
    // A smaller piece of continent isn't cut in two.
    const piece = whole.get(land[r])
    for (const q of piece ?? [r]) take(q, cost, packed & 1)
  }

  const ocean: SimPlate = {
    w: [0, 0, 0],
    frame: old.frame.slice(),
    alive: true,
    owned: new Uint8Array(count),
    crust: old.crust.slice(),
    thickness: old.thickness.slice(),
    born: old.born.slice(),
    volcanic: old.volcanic.slice(),
  }
  for (let r = 0; r < count; r++) {
    if (side[r] <= 0) continue
    ocean.owned[r] = 1
    old.owned[r] = 0
  }
  // Set the floor moving towards the continent at FOUNDER_SPEED.
  const turn = [0, 0, 0]
  for (const r of stretch) {
    for (let k = offsets[r]; k < offsets[r + 1]; k++) {
      const n = neighbors[k]
      if (land[n] !== continent) continue
      const t = cross(
        [xyz[3 * r], xyz[3 * r + 1], xyz[3 * r + 2]],
        [xyz[3 * n], xyz[3 * n + 1], xyz[3 * n + 2]],
      )
      const len = length(t) || 1
      for (let i = 0; i < 3; i++) turn[i] += t[i] / len
      break
    }
  }
  const f = old.frame
  const t = [0, 1, 2].map(
    (i) => f[3 * i] * turn[0] + f[3 * i + 1] * turn[1] + f[3 * i + 2] * turn[2],
  )
  const k = FOUNDER_SPEED / sim.radiusKm / (length(t) || 1)
  ocean.w = [old.w[0] + k * t[0], old.w[1] + k * t[1], old.w[2] + k * t[2]]
  const target = plates.indexOf(old)
  if (slot < 0) slot = plates.push(ocean) - 1
  else plates[slot] = ocean
  for (let c = 0; c < count; c++) {
    if (sim.plate[c] === target && ocean.owned[sim.ref[c]]) sim.plate[c] = slot
  }
  sim.nextFounder = sim.time + randomBetween(sim.random, ...FOUNDER_EVERY)
}

/** A plate's pieces of continent, in its own frame: each cell's piece (−1 for none) and their sizes in cells. */
function continentsOf(grid: Grid, p: SimPlate): { land: Int32Array; sizes: number[] } {
  const { offsets, neighbors, count } = grid
  const land = new Int32Array(count).fill(-1)
  const sizes: number[] = []
  const isLand = (r: number) => p.owned[r] === 1 && p.crust[r] === CRUST.continental
  for (let s = 0; s < count; s++) {
    if (land[s] >= 0 || !isLand(s)) continue
    const queue = [s]
    land[s] = sizes.length
    for (let i = 0; i < queue.length; i++) {
      for (let k = offsets[queue[i]]; k < offsets[queue[i] + 1]; k++) {
        const n = neighbors[k]
        if (land[n] >= 0 || !isLand(n)) continue
        land[n] = sizes.length
        queue.push(n)
      }
    }
    sizes.push(queue.length)
  }
  return { land, sizes }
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
  if (target < 0 || area[target] < sim.plate.length / 20) return
  let slot = sim.plates.findIndex((p) => !p.alive)
  if (slot < 0 && sim.plates.length >= MAX_PLATES) return
  // The plate's centre in the world, and a random direction across it for the rift.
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
  const old = sim.plates[target]
  const half: SimPlate = {
    w: [0, 0, 0],
    frame: old.frame.slice(),
    alive: true,
    owned: new Uint8Array(old.owned.length),
    crust: old.crust.slice(),
    thickness: old.thickness.slice(),
    born: old.born.slice(),
    volcanic: old.volcanic.slice(),
  }
  // Split the plate's cells (in its own frame) into two halves grown from
  // seeds on either side of it over noisy ground, so the rift wanders as
  // real ones do (along old weaknesses) rather than running dead straight.
  const f = old.frame
  const worldDot = (r: number, v: number[]) => {
    const rx = xyz[3 * r]
    const ry = xyz[3 * r + 1]
    const rz = xyz[3 * r + 2]
    return (
      v[0] * (f[0] * rx + f[1] * ry + f[2] * rz) +
      v[1] * (f[3] * rx + f[4] * ry + f[5] * rz) +
      v[2] * (f[6] * rx + f[7] * ry + f[8] * rz)
    )
  }
  let seedA = -1
  let seedB = -1
  for (let r = 0; r < old.owned.length; r++) {
    if (!old.owned[r]) continue
    if (seedA < 0 || worldDot(r, normal) > worldDot(seedA, normal)) seedA = r
    if (seedB < 0 || worldDot(r, normal) < worldDot(seedB, normal)) seedB = r
  }
  const side = new Int8Array(old.owned.length)
  const heap = new Heap()
  heap.push(0, seedA * 2)
  heap.push(0, seedB * 2 + 1)
  const { offsets, neighbors } = sim.grid
  while (heap.size) {
    const [cost, packed] = heap.pop()
    const r = packed >> 1
    if (side[r]) continue
    side[r] = packed & 1 ? -1 : 1
    for (let k = offsets[r]; k < offsets[r + 1]; k++) {
      const n = neighbors[k]
      if (!old.owned[n] || side[n]) continue
      const rough =
        1 + 0.9 * fbm(sim.riftNoise, 3 * xyz[3 * n], 3 * xyz[3 * n + 1], 3 * xyz[3 * n + 2], 3)
      heap.push(cost + Math.max(0.1, rough), n * 2 + (packed & 1))
    }
  }
  for (let r = 0; r < old.owned.length; r++) {
    if (old.owned[r] && side[r] > 0) {
      half.owned[r] = 1
      old.owned[r] = 0
    }
  }
  // The halves turn apart about an axis through the rift, so they part across it.
  const axis = cross(mid, normal)
  const k = RIFT_SPEED / sim.radiusKm
  const w = old.w
  half.w = [w[0] + k * axis[0], w[1] + k * axis[1], w[2] + k * axis[2]]
  old.w = [w[0] - k * axis[0], w[1] - k * axis[1], w[2] - k * axis[2]]
  if (slot < 0) slot = sim.plates.push(half) - 1
  else sim.plates[slot] = half
  for (let c = 0; c < sim.plate.length; c++) {
    if (sim.plate[c] === target && half.owned[sim.ref[c]]) sim.plate[c] = slot
  }
}

/** A compact frame of the simulation's current state. */
export function frameOf(sim: Sim, ma: number): Frame {
  const count = sim.plate.length
  const elevation = surfaceHeights(sim, sim.waterPct, sim.swell)
  const rock = rocks(sim)
  wearShores(sim.grid, elevation, shoreRoughness(sim.grid, elevation, rock), sim.waterPct)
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
    volcanic: new Uint8Array(count),
    rock: new Uint8Array(count),
    hotspots: sim.hotspots,
  }
  for (let c = 0; c < count; c++) {
    frame.thicknessKm[c] = Math.round(sim.thicknessKm[c])
    frame.ageMyr[c] = Math.min(65535, Math.max(0, Math.round(sim.ageMyr[c])))
    frame.elevation[c] = Math.max(-32768, Math.min(32767, Math.round(elevation[c])))
    frame.volcanic[c] = Math.min(255, Math.round(sim.volcanic[c] / 100))
    frame.rock[c] = Math.round(100 * rock[c])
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
