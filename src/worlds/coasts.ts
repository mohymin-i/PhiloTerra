/**
 * What shapes a coast below the grid's scale: how ragged it is, and the
 * waves that smooth it.
 *
 * Earth's coasts run from nearly straight (South Africa's, of fractal
 * dimension 1.02) to very ragged (western Britain's, 1.25: Mandelbrot 1967,
 * Science 156, from Richardson's measurements). Hard rock holds out as
 * headlands where soft rock beside it is cut back, mountains by the sea
 * drown into inlets, and ice carved fjords and skerries into the coasts of
 * high latitudes (Norway, British Columbia, southern Chile). Elsewhere
 * waves wear headlands back and carry the sand along the shore to fill the
 * bays, so low, soft coasts end up smooth, with long beaches. How much each
 * counts is tuned so worlds' coasts spread as Earth's do (coasts.test.ts).
 */
import type { Grid } from './grid'
import { hardness } from './rocks'
import { quantile } from './tectonics'

/** How much hard rock, steep ground and past ice each make a coast ragged (tuned). */
const BY_ROCK = 0.5
const BY_RELIEF = 0.6
const BY_ICE = 0.7
/** Sea floor with no land in reach: about as uneven as a middling coast, whatever its latitude. */
const OPEN_SEA = 0.4
/** Relief within a cell's reach of the shore that makes a coast as ragged as relief can, m. */
const STEEP_M = 900
/**
 * Ice age ice reached the sea from about 45° and commonly from 60°. Like the
 * rivers' runoff through the history, this is Earth's, by latitude: the
 * land's shape doesn't depend on the climate settings.
 */
const ICE_FROM = 45
const ICE_FULL = 60
/** Waves and tides move sand to about this deep, and build no higher, m (tuned with the passes). */
const REACH_M = 150
/** Ground higher, and water deeper, than this is out of the waves' reach altogether, m. */
const BEYOND_M = 4 * REACH_M
const PASSES = 3
/** How far a pass takes the smoothest shore towards its surroundings' average. */
const PACE = 0.7

const clamp01 = (v: number) => Math.max(0, Math.min(1, v))

/** How ragged the coast would be at each cell, 0 (smooth) to 1 (fjords). */
export function shoreRoughness(
  grid: Grid,
  elevation: ArrayLike<number>,
  rock: ArrayLike<number>,
): Float32Array {
  const { count, offsets, neighbors, xyz } = grid
  const rough = new Float32Array(count)
  for (let c = 0; c < count; c++) {
    // The land around: its highest ground, and its rock on average.
    let highest = 0
    let hard = 0
    let land = 0
    for (let k = offsets[c] - 1; k < offsets[c + 1]; k++) {
      const n = k < offsets[c] ? c : neighbors[k]
      if (elevation[n] <= 0) continue
      highest = Math.max(highest, elevation[n])
      if (!rock[n]) continue
      hard += hardness(rock[n])
      land++
    }
    if (highest === 0) {
      rough[c] = OPEN_SEA
      continue
    }
    // An ocean island's volcanic rock is middling hard.
    const ofRock = land ? hard / land : hardness(1)
    const lat = (Math.asin(Math.min(1, Math.abs(xyz[3 * c + 2]))) * 180) / Math.PI
    const relief = clamp01(highest / STEEP_M)
    // Ice cuts deepest where the land is high or the rock hard enough to keep its marks.
    const ice = clamp01((lat - ICE_FROM) / (ICE_FULL - ICE_FROM)) * Math.max(relief, ofRock)
    rough[c] = clamp01(BY_ROCK * ofRock + BY_RELIEF * relief + BY_ICE * ice)
  }
  return rough
}

/**
 * Waves working on the shores: the low ground and shallow sea floor by the
 * coast (within REACH_M of sea level) move towards their surroundings'
 * average, the more the smoother the coast, which wears back lone points
 * and fills narrow bays. High ground and deep water stay as they are. Then
 * sea level is set again so `waterPct` of the surface stays under water.
 */
export function wearShores(
  grid: Grid,
  elevation: Float32Array,
  rough: Float32Array,
  waterPct: number,
): void {
  if (waterPct <= 0 || waterPct >= 100) return
  const { count, offsets, neighbors } = grid
  const reach = (e: number) => Math.max(-REACH_M, Math.min(REACH_M, e))
  const change = new Float32Array(count)
  for (let pass = 0; pass < PASSES; pass++) {
    change.fill(0)
    for (let c = 0; c < count; c++) {
      if (Math.abs(elevation[c]) > BEYOND_M) continue
      let sum = 0
      let shore = false
      for (let k = offsets[c]; k < offsets[c + 1]; k++) {
        const e = elevation[neighbors[k]]
        sum += reach(e)
        if (e > 0 !== elevation[c] > 0) shore = true
      }
      if (!shore) continue
      const mean = sum / (offsets[c + 1] - offsets[c])
      change[c] = PACE * (1 - rough[c]) * (mean - reach(elevation[c]))
    }
    for (let c = 0; c < count; c++) elevation[c] += change[c]
  }
  const level = quantile(elevation, waterPct / 100)
  for (let c = 0; c < count; c++) elevation[c] -= level
}

/**
 * The shores of a height raster, rounded off: near sea level the heights
 * blend into their average over about a cell, the more the smoother the
 * coast, so a smooth one curves instead of following the grid's straight
 * triangle edges.
 */
export function roundShores(
  elevation: Float32Array,
  rough: Float32Array,
  width: number,
  height: number,
  spacing: number,
): Float32Array {
  // Two box blurs each way, about half a cell to either side.
  const reach = (spacing / 2) * (height / Math.PI)
  let from = elevation
  for (let pass = 0; pass < 2; pass++) {
    const across = new Float32Array(from.length)
    for (let row = 0; row < height; row++) {
      const cos = Math.cos(Math.PI / 2 - ((row + 0.5) * Math.PI) / height)
      const r = Math.min(width >> 2, Math.max(1, Math.round(reach / Math.max(0.02, cos))))
      const at = row * width
      let sum = 0
      for (let i = -r; i <= r; i++) sum += from[at + ((i + width) % width)]
      for (let col = 0; col < width; col++) {
        across[at + col] = sum / (2 * r + 1)
        sum += from[at + ((col + r + 1) % width)] - from[at + ((col - r + width) % width)]
      }
    }
    const down = new Float32Array(from.length)
    const r = Math.max(1, Math.round(reach))
    const rowAt = (row: number) => Math.max(0, Math.min(height - 1, row)) * width
    for (let col = 0; col < width; col++) {
      let sum = 0
      for (let i = -r; i <= r; i++) sum += across[rowAt(i) + col]
      for (let row = 0; row < height; row++) {
        down[row * width + col] = sum / (2 * r + 1)
        sum += across[rowAt(row + r + 1) + col] - across[rowAt(row - r) + col]
      }
    }
    from = down
  }
  return elevation.map((e, s) => {
    const near = Math.exp(-((e / BEYOND_M) ** 2))
    return e + near * (1 - 0.7 * rough[s]) * (from[s] - e)
  })
}
