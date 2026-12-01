/**
 * Grid fields resampled onto a latitude/longitude raster, which map tiles
 * can sample quickly. Where each raster sample falls on the grid (its
 * triangle and weights) is worked out once per grid and reused for every
 * field and every world.
 */
import { clamp, mod } from '../lib/math'
import { locate, nearestCell, type Grid } from './grid'

export interface RasterPlan {
  width: number
  height: number
  /** Per sample: the three cells of its triangle and their weights. */
  cells: Uint32Array
  weights: Float32Array
  /** Per sample: the nearest cell, for values that don't blend (plate ids). */
  nearest: Uint32Array
}

/** Samples sit at pixel centres: row 0 is just south of the North Pole, column 0 just east of 180° W. */
export function rasterPlan(grid: Grid, width: number, height: number): RasterPlan {
  const n = width * height
  const cells = new Uint32Array(3 * n)
  const weights = new Float32Array(3 * n)
  const nearest = new Uint32Array(n)
  const cosLon = new Float64Array(width)
  const sinLon = new Float64Array(width)
  for (let col = 0; col < width; col++) {
    const lambda = -Math.PI + ((col + 0.5) * 2 * Math.PI) / width
    cosLon[col] = Math.cos(lambda)
    sinLon[col] = Math.sin(lambda)
  }
  let rowStart = -1
  for (let row = 0; row < height; row++) {
    const phi = Math.PI / 2 - ((row + 0.5) * Math.PI) / height
    const cosLat = Math.cos(phi)
    const z = Math.sin(phi)
    // Each lookup starts from its neighbour's answer, so it is a step or two.
    let hint = rowStart
    for (let col = 0; col < width; col++) {
      const x = cosLat * cosLon[col]
      const y = cosLat * sinLon[col]
      const cell = nearestCell(grid, x, y, z, hint)
      hint = cell
      if (col === 0) rowStart = cell
      const s = row * width + col
      nearest[s] = cell
      const b = locate(grid, x, y, z, cell)
      cells.set(b.cells, 3 * s)
      weights.set(b.weights, 3 * s)
    }
  }
  return { width, height, cells, weights, nearest }
}

/** A field blended smoothly between cells. */
export function rasterizeSmooth(plan: RasterPlan, values: ArrayLike<number>): Float32Array {
  const { cells, weights } = plan
  const out = new Float32Array(plan.width * plan.height)
  for (let s = 0; s < out.length; s++) {
    const k = 3 * s
    out[s] =
      weights[k] * values[cells[k]] +
      weights[k + 1] * values[cells[k + 1]] +
      weights[k + 2] * values[cells[k + 2]]
  }
  return out
}

/** A field taken from the nearest cell (categories such as plate ids, or a lake's level). */
export function rasterizeNearest<T extends Uint8Array | Float32Array>(
  plan: RasterPlan,
  values: T,
): T {
  const size = plan.width * plan.height
  const out = (values instanceof Float32Array ? new Float32Array(size) : new Uint8Array(size)) as T
  for (let s = 0; s < size; s++) out[s] = values[plan.nearest[s]]
  return out
}

/** Bilinear sample of a raster at a latitude and longitude (degrees), wrapping at ±180°. */
export function sampleSmooth(
  raster: Float32Array,
  width: number,
  height: number,
  lat: number,
  lon: number,
): number {
  const fx = ((lon + 180) / 360) * width - 0.5
  const fy = ((90 - lat) / 180) * height - 0.5
  const x0 = Math.floor(fx)
  const y0 = Math.floor(fy)
  const tx = fx - x0
  const ty = fy - y0
  const xa = mod(x0, width)
  const xb = mod(x0 + 1, width)
  const ya = clamp(y0, 0, height - 1) * width
  const yb = clamp(y0 + 1, 0, height - 1) * width
  const top = raster[ya + xa] * (1 - tx) + raster[ya + xb] * tx
  const bottom = raster[yb + xa] * (1 - tx) + raster[yb + xb] * tx
  return top * (1 - ty) + bottom * ty
}

/** Index of the raster sample nearest a latitude and longitude. */
export function sampleIndex(width: number, height: number, lat: number, lon: number): number {
  const col = mod(Math.floor(((lon + 180) / 360) * width), width)
  const row = clamp(Math.floor(((90 - lat) / 180) * height), 0, height - 1)
  return row * width + col
}
