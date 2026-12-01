/**
 * What kind of place a spot on a world is: a range where continents
 * collide, a volcanic arc above a sinking plate, a mid-ocean ridge, an old
 * shield… Geologists sort Earth's landforms by the plate setting that made
 * them (Dewey & Bird 1970, J. Geophys. Res. 75, "Mountain belts and the new
 * global tectonics"; Wilson 1966), and the same reading works here: from a
 * spot's crust, its volcanoes and the plate boundaries within a few cells.
 */
import type { Grid } from './grid'
import type { Frame } from './history'
import { BOUNDARY, CRUST, CONTINENTAL_KM, plateVelocity } from './tectonics'

export type LandformKind =
  | 'collision'
  | 'continental-arc'
  | 'island-arc'
  | 'trench'
  | 'ridge'
  | 'ridge-island'
  | 'rift'
  | 'transform'
  | 'hotspot-island'
  | 'hotspot-continent'
  | 'seamounts'
  | 'old-mountains'
  | 'craton'
  | 'accreted'
  | 'shelf'
  | 'abyssal'
  | 'shield-volcano'

export const LANDFORM_KINDS: readonly LandformKind[] = [
  'collision',
  'continental-arc',
  'island-arc',
  'trench',
  'ridge',
  'ridge-island',
  'rift',
  'transform',
  'hotspot-island',
  'hotspot-continent',
  'seamounts',
  'old-mountains',
  'craton',
  'accreted',
  'shelf',
  'abyssal',
  'shield-volcano',
]

export interface Landform {
  kind: LandformKind
  /** The plate across the boundary that shapes this spot. */
  otherPlate?: number
  /** How fast the plates meet, part or slide past each other there, cm a year. */
  rateCmPerYear?: number
  /** How far that boundary is, km. */
  distanceKm?: number
  /** A ridge risen above the sea over a hotspot (Iceland). */
  hotspot?: boolean
}

/**
 * Cells (~110 km each on an Earth-sized world) within which a converging
 * boundary still shapes the land: arcs rise ~100–300 km behind a trench,
 * and the Andes and the Himalaya are 200–400 km across.
 */
const CONVERGENT_REACH = 3
/** Volcanoes at least this high count, hundreds of metres. */
const VOLCANO_MIN = 3
/** A stagnant lid's volcanoes count as giant shields from this height, hundreds of metres (Olympus Mons is ~22 km, Mauna Loa ~9 km from the sea floor). */
const SHIELD_MIN = 10
/**
 * Continental crust this much thicker than usual, km, is a mountain range's
 * root: an active one near a converging boundary, an old one far from any.
 * The Appalachians' crust is still ~45–50 km thick, against ~39 km for the
 * continents on average (Christensen & Mooney 1995).
 */
const ROOT_KM = 4
/**
 * A ridge's floor is young: even at the slowest spreading, ~1 cm a year
 * each way, floor one cell (~110 km) from the axis is ~11 Myr old. Older
 * floor where plates have only begun to part isn't a ridge (yet).
 */
const RIDGE_AGE_MYR = 20
/**
 * Continental crust older than this, Myr, is a craton's: Earth's shields
 * are Archean and Proterozoic, over a billion years old (Condie 2016,
 * Earth as an Evolving Planetary System).
 */
const CRATON_AGE_MYR = 1000

interface Near {
  cell: number
  steps: number
}

/**
 * The landform at one cell of a frame. `height` (m, from sea level) is the
 * spot's own where it differs from the cell's average: by a coast, the
 * spot can be under the sea while most of its cell is land.
 */
export function landformAt(
  frame: Frame,
  grid: Grid,
  cell: number,
  radiusKm: number,
  height: number = frame.elevation[cell],
): Landform {
  const { offsets, neighbors, xyz } = grid
  const { crust, boundary, plate, volcanic } = frame
  const spacingKm = grid.spacing * radiusKm
  const continental = crust[cell] === CRUST.continental

  // The nearest boundary of each kind, and hotspot, within reach.
  const near: Record<number, Near | undefined> = {}
  let hotspot: number | null = null
  const hotspots = new Set(frame.hotspots)
  const seen = new Set([cell])
  let ring = [cell]
  for (let steps = 0; steps <= CONVERGENT_REACH; steps++) {
    for (const c of ring) {
      const b = boundary[c]
      if (b && !near[b]) near[b] = { cell: c, steps }
      if (hotspot === null && hotspots.has(c)) hotspot = steps
    }
    const next: number[] = []
    for (const c of ring) {
      for (let k = offsets[c]; k < offsets[c + 1]; k++) {
        const n = neighbors[k]
        if (!seen.has(n)) {
          seen.add(n)
          next.push(n)
        }
      }
    }
    ring = next
  }

  /** The boundary's two sides: the cell on this spot's side and one across it. */
  const sides = (b: number) => {
    let across = -1
    for (let k = offsets[b]; k < offsets[b + 1]; k++) {
      const n = neighbors[k]
      if (plate[n] === plate[b]) continue
      // Prefer continental crust across: it decides whether continents collide.
      if (across < 0 || crust[n] === CRUST.continental) across = n
    }
    if (across < 0) return null
    return plate[cell] === plate[across] ? { mine: across, theirs: b } : { mine: b, theirs: across }
  }
  /** How fast the plates close (+) or part (−) there, and slide past each other, cm a year. */
  const motion = (mine: number, theirs: number) => {
    const x = xyz[3 * mine]
    const y = xyz[3 * mine + 1]
    const z = xyz[3 * mine + 2]
    const a = plateVelocity(frame.plates[plate[mine]], x, y, z, radiusKm)
    const b = plateVelocity(frame.plates[plate[theirs]], x, y, z, radiusKm)
    const rel = [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
    const d = [xyz[3 * theirs] - x, xyz[3 * theirs + 1] - y, xyz[3 * theirs + 2] - z]
    const len = Math.hypot(d[0], d[1], d[2])
    const closing = (rel[0] * d[0] + rel[1] * d[1] + rel[2] * d[2]) / len
    // 1 km per million years is 0.1 cm a year.
    return { closing: closing * 0.1, speed: Math.hypot(rel[0], rel[1], rel[2]) * 0.1 }
  }
  const at = (kind: LandformKind, n: Near, rate: 'closing' | 'parting' | 'sliding'): Landform => {
    const s = sides(n.cell)
    if (!s) return { kind }
    const m = motion(s.mine, s.theirs)
    const value = rate === 'closing' ? m.closing : rate === 'parting' ? -m.closing : m.speed
    return {
      kind,
      otherPlate: plate[s.theirs],
      rateCmPerYear: Math.max(0, value),
      distanceKm: n.steps * spacingKm,
    }
  }

  // A planet with one shell: only its volcanoes and its crust tell places apart.
  if (frame.plates.length === 1 || frame.plates.every((p) => p.omega === 0)) {
    if (volcanic[cell] >= SHIELD_MIN) return { kind: 'shield-volcano' }
    return quiet(frame, cell, height)
  }

  const divergent = near[BOUNDARY.divergent]
  if (hotspot !== null && hotspot <= 1 && volcanic[cell] >= VOLCANO_MIN) {
    if (!continental && height > 0 && divergent && divergent.steps <= 2) {
      return { ...at('ridge-island', divergent, 'parting'), hotspot: true }
    }
    return { kind: continental ? 'hotspot-continent' : 'hotspot-island' }
  }

  const convergent = near[BOUNDARY.convergent]
  if (convergent) {
    const s = sides(convergent.cell)
    if (s) {
      const mine = crust[s.mine] === CRUST.continental
      const theirs = crust[s.theirs] === CRUST.continental
      // Mountains: crust thickened by the plates meeting, standing above the sea.
      const range = continental && mountainous(frame, cell, height)
      if (range && mine && theirs) return at('collision', convergent, 'closing')
      if (range && mine) return at('continental-arc', convergent, 'closing')
      if (!continental && !mine) {
        // Ocean floor meeting ocean floor: the older, colder and denser sinks.
        const sinks = theirs || frame.ageMyr[s.mine] > frame.ageMyr[s.theirs]
        if (sinks && convergent.steps === 0) return at('trench', convergent, 'closing')
        if (!sinks && volcanic[cell] >= VOLCANO_MIN) return at('island-arc', convergent, 'closing')
      }
    }
  }

  if (divergent && divergent.steps === 0) {
    if (continental) return at('rift', divergent, 'parting')
    if (frame.ageMyr[cell] <= RIDGE_AGE_MYR) {
      return at(height > 0 ? 'ridge-island' : 'ridge', divergent, 'parting')
    }
  }
  const transform = near[BOUNDARY.transform]
  if (transform && transform.steps === 0) return at('transform', transform, 'sliding')

  if (!continental && volcanic[cell] >= VOLCANO_MIN) return { kind: 'seamounts' }
  return quiet(frame, cell, height)
}

/** Continental crust with a mountain range's root, standing above the sea. */
export function mountainous(frame: Frame, cell: number, height: number): boolean {
  return frame.thicknessKm[cell] >= CONTINENTAL_KM + ROOT_KM && height > 0
}

/** Ground no plate boundary is shaping: what its crust's thickness and age make it. */
function quiet(frame: Frame, cell: number, height: number): Landform {
  if (frame.crust[cell] !== CRUST.continental) return { kind: 'abyssal' }
  if (height < 0) return { kind: 'shelf' }
  if (mountainous(frame, cell, height)) return { kind: 'old-mountains' }
  return { kind: frame.ageMyr[cell] >= CRATON_AGE_MYR ? 'craton' : 'accreted' }
}

/** Every cell's landform, for checking how a world's surface divides up. */
export function landforms(frame: Frame, grid: Grid, radiusKm: number): LandformKind[] {
  return Array.from({ length: grid.count }, (_, c) => landformAt(frame, grid, c, radiusKm).kind)
}
