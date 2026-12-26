/**
 * The grids the coastlines of other times are worked out from, shared with
 * the script that builds them (scripts/build-coastlines-data.ts):
 *
 * - today's heights around the coasts, in tiles of 10° with a margin, plus
 *   one coarse grid of the whole Earth for the zoomed-out map;
 * - how high the sea stood against each spot's ground, on a 1° grid per
 *   moment (the ground itself sank under the ice sheets and rose again);
 * - the ice sheets' thickness, on a 0.25° grid per moment.
 */
import { clamp } from '../lib/math.ts'

/** A regular grid: row 0 at the north, column 0 at 180° W; values at cell centres. */
export interface HeightGrid {
  /** Height codes, see `heightOf`. */
  codes: Uint8Array
  width: number
  height: number
  /** Position of the first cell's centre, and the cells' size (degrees). */
  west: number
  north: number
  step: number
}

export const TILE_DEG = 10
/** Cells per degree of the tiles, and the cells each tile repeats of its neighbours. */
export const TILE_CELLS = 60
export const TILE_MARGIN = 3
export const TILE_WIDTH = TILE_DEG * TILE_CELLS + 2 * TILE_MARGIN
/** Cells per degree of the whole Earth's grid. */
export const OVERVIEW_CELLS = 8

/** Code of what no sea level reaches: high ground. */
export const HIGH = 255
/** Code of the deep sea, below any sea level of the time. */
const DEEP = 0
/** Steps of 5 m from 230 m down (the lowest modelled sea), of 1 m from 150 m down to 40 m up, then of 7 m. */
const LOWEST = -230
const LOW_STEP = 5
const FINE_FROM = -150
const FINE_TO = 40
const HIGH_STEP = 7
const FINE_CODE = 1 + (FINE_FROM - LOWEST) / LOW_STEP
const HIGH_CODE = FINE_CODE + FINE_TO - FINE_FROM

/** Codes below this are under today's sea. */
export const SEA_CODES = FINE_CODE - FINE_FROM

/**
 * A height (m) as a byte: to the metre where the sea has mostly stood, and
 * coarser down to where it stood lowest and up to where land has risen from
 * it since the ice.
 */
export function heightCode(metres: number): number {
  if (metres < LOWEST) return DEEP
  if (metres < FINE_FROM) return 1 + Math.floor((metres - LOWEST) / LOW_STEP)
  if (metres < FINE_TO) return FINE_CODE + Math.floor(metres - FINE_FROM)
  return Math.min(HIGH, HIGH_CODE + Math.floor((metres - FINE_TO) / HIGH_STEP))
}

/** The height a code stands for (m), at the middle of its step. */
export function heightOf(code: number): number {
  if (code === DEEP) return -1000
  if (code < FINE_CODE) return LOWEST + (code - 0.5) * LOW_STEP
  if (code < HIGH_CODE) return FINE_FROM + (code - FINE_CODE) + 0.5
  return FINE_TO + (code - HIGH_CODE + 0.5) * HIGH_STEP
}

export const SEA_WIDTH = 361
export const SEA_HEIGHT = 181
export const ICE_CELLS = 4
export const ICE_WIDTH = 360 * ICE_CELLS + 1
export const ICE_HEIGHT = 180 * ICE_CELLS + 1
/** Metres of ice per step of the ice grids. */
export const ICE_STEP = 25

/** Bilinear value of a whole-Earth grid whose rows run from 90° N and columns from 180° W, both ends included. */
export function sampleGlobal(
  grid: ArrayLike<number>,
  width: number,
  perDegree: number,
  lat: number,
  lon: number,
): number {
  const x = clamp((lon + 180) * perDegree, 0, 360 * perDegree - 1e-6)
  const y = clamp((90 - lat) * perDegree, 0, 180 * perDegree - 1e-6)
  const col = Math.floor(x)
  const row = Math.floor(y)
  const fx = x - col
  const fy = y - row
  const i = row * width + col
  return (
    (grid[i] * (1 - fx) + grid[i + 1] * fx) * (1 - fy) +
    (grid[i + width] * (1 - fx) + grid[i + width + 1] * fx) * fy
  )
}

/** `public/data/coastlines/index.json`. */
export interface CoastlinesIndex {
  /** Moments with a sea-level grid, and with an ice grid (years before 1950, ascending). */
  sea: number[]
  ice: number[]
  /** Before the grids: the global mean sea level (m) by years before 1950. */
  mean: [number, number][]
  /** Tiles that hold any coast ("row_col", from 90° N and 180° W). */
  tiles: string[]
}

/** A moment between two grids: the one after it, the one before it, and how far towards the latter. */
export function bracket(moments: readonly number[], bp: number): [number, number, number] | null {
  const last = moments[moments.length - 1]
  if (bp > last) return null
  const i = moments.findIndex((m) => m >= bp)
  if (i <= 0) return [moments[0], moments[0], 0]
  return [moments[i - 1], moments[i], (bp - moments[i - 1]) / (moments[i] - moments[i - 1])]
}
