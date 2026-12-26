/**
 * Draws what a map of today's Earth gets wrong about another time: seabed
 * that was dry land, land that was under the sea, and ice sheets. Everything
 * else is left clear, so the base map shows through with its real coast.
 */
import type { MultiPolygon, Polygon } from 'geojson'
import { inPart, polygonParts } from '../lib/polygons'
import { mercatorLatitude } from '../map/terrarium'
import {
  heightOf,
  ICE_CELLS,
  ICE_WIDTH,
  sampleGlobal,
  SEA_CODES,
  SEA_WIDTH,
  type HeightGrid,
} from './grids'

/** The Earth of a moment, as far as its coasts go. */
export interface PastEarth {
  /** How high the sea stood against the ground at a spot, compared with today (m). */
  seaLevel: (lat: number, lon: number) => number
  /** Thickness of the ice sheet at a spot (in steps of ICE_STEP), or 0; null where no record says. */
  ice: ((lat: number, lon: number) => number) | null
}

export interface Moment {
  before: Int16Array
  after: Int16Array
  /** How far from `after` (0) towards `before` (1) the moment is. */
  t: number
}

export function pastEarth(
  sea: Moment | number,
  ice: { before: Uint8Array; after: Uint8Array; t: number } | null,
): PastEarth {
  return {
    seaLevel:
      typeof sea === 'number'
        ? () => sea
        : (lat, lon) =>
            (sampleGlobal(sea.after, SEA_WIDTH, 1, lat, lon) * (1 - sea.t) +
              sampleGlobal(sea.before, SEA_WIDTH, 1, lat, lon) * sea.t) /
            10,
    ice:
      ice &&
      ((lat, lon) =>
        sampleGlobal(ice.after, ICE_WIDTH, ICE_CELLS, lat, lon) * (1 - ice.t) +
        sampleGlobal(ice.before, ICE_WIDTH, ICE_CELLS, lat, lon) * ice.t),
  }
}

/**
 * The least change of sea level drawn (m). Below it the heights, averaged
 * over 2 km and off by metres on low coasts, can't tell a moved shore from
 * an unmoved one.
 */
export const LEAST_CHANGE = 3

/** The base map's sea; land the sea has since taken, a shade sandier than land; ice. */
export const WATER = [158, 189, 255] as const
export const LOST_LAND = [235, 222, 190] as const
const ICE = [240, 247, 252] as const

/** A height grid with, per cell, whether today's sea is within two cells of it. */
export interface CoastGrid extends HeightGrid {
  nearSea: Uint8Array
}

const NEAR = 2

export function coastGrid(grid: HeightGrid): CoastGrid {
  const { codes, width, height } = grid
  // Spread along the rows, then down the columns.
  const across = new Uint8Array(codes.length)
  const nearSea = new Uint8Array(codes.length)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (codes[y * width + x] >= SEA_CODES) continue
      const to = Math.min(width - 1, x + NEAR)
      for (let k = Math.max(0, x - NEAR); k <= to; k++) across[y * width + k] = 1
    }
  }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!across[y * width + x]) continue
      const to = Math.min(height - 1, y + NEAR)
      for (let k = Math.max(0, y - NEAR); k <= to; k++) nearSea[k * width + x] = 1
    }
  }
  return { ...grid, nearSea }
}

const HEIGHTS = Float32Array.from({ length: 256 }, (_, code) => heightOf(code))

/** Height at a spot, between the four cells around it, or null outside the grid. */
export function heightAt(grid: HeightGrid, lat: number, lon: number): number | null {
  const x = (lon - grid.west) / grid.step
  const y = (grid.north - lat) / grid.step
  const col = Math.min(Math.max(0, Math.floor(x)), grid.width - 2)
  const row = Math.min(Math.max(0, Math.floor(y)), grid.height - 2)
  if (x - col < -1 || x - col > 2 || y - row < -1 || y - row > 2) return null
  const fx = Math.min(1, Math.max(0, x - col))
  const fy = Math.min(1, Math.max(0, y - row))
  const i = row * grid.width + col
  const c = grid.codes
  return (
    (HEIGHTS[c[i]] * (1 - fx) + HEIGHTS[c[i + 1]] * fx) * (1 - fy) +
    (HEIGHTS[c[i + grid.width]] * (1 - fx) + HEIGHTS[c[i + grid.width + 1]] * fx) * fy
  )
}

function isNearSea(grid: CoastGrid, lat: number, lon: number): boolean {
  const x = Math.min(grid.width - 1, Math.max(0, Math.round((lon - grid.west) / grid.step)))
  const y = Math.min(grid.height - 1, Math.max(0, Math.round((grid.north - lat) / grid.step)))
  return grid.nearSea[y * grid.width + x] === 1
}

export type Change = 'land' | 'sea' | 'ice' | null

/** What was at a spot, where today's map doesn't show it. */
export function changeAt(
  earth: PastEarth,
  grid: CoastGrid | null,
  lat: number,
  lon: number,
): Change {
  if (earth.ice && earth.ice(lat, lon) > 1) return 'ice'
  if (!grid) return null
  const sea = earth.seaLevel(lat, lon)
  if (Math.abs(sea) < LEAST_CHANGE) return null
  const height = heightAt(grid, lat, lon)
  if (height === null) return null
  // Dry: painted over today's water and the shore beside it, whose exact line
  // the grid doesn't know, but not over the rest of today's land.
  if (sea < 0) return height > sea && isNearSea(grid, lat, lon) ? 'land' : null
  // Flooded: the shallows too, for the same reason.
  return height < sea && height > -20 ? 'sea' : null
}

export const TILE_SIZE = 256

/** The spots of a map tile, for finding the height tiles it needs. */
export function tileBounds(z: number, x: number, y: number) {
  const n = 2 ** z
  return {
    west: (x / n) * 360 - 180,
    east: ((x + 1) / n) * 360 - 180,
    north: mercatorLatitude(y / n),
    south: mercatorLatitude((y + 1) / n),
  }
}

/** A tile's pixels (RGBA), or null when nothing in it differs from today. */
export function renderCoasts(
  earth: PastEarth,
  gridAt: (lat: number, lon: number) => CoastGrid | null,
  /** Where maps of the time are drawn instead (the Netherlands since 5500 BCE). */
  mapped: (Polygon | MultiPolygon)[],
  z: number,
  x: number,
  y: number,
): Uint8ClampedArray<ArrayBuffer> | null {
  const out = new Uint8ClampedArray(TILE_SIZE * TILE_SIZE * 4)
  const n = 2 ** z
  const parts = mapped.flatMap(polygonParts)
  let any = false
  for (let py = 0; py < TILE_SIZE; py++) {
    const lat = mercatorLatitude((y + (py + 0.5) / TILE_SIZE) / n)
    for (let px = 0; px < TILE_SIZE; px++) {
      const lon = ((x + (px + 0.5) / TILE_SIZE) / n) * 360 - 180
      const change = changeAt(earth, gridAt(lat, lon), lat, lon)
      if (!change || parts.some((rings) => inPart(lon, lat, rings))) continue
      const colour = change === 'ice' ? ICE : change === 'land' ? LOST_LAND : WATER
      out.set(colour, 4 * (py * TILE_SIZE + px))
      out[4 * (py * TILE_SIZE + px) + 3] = 255
      any = true
    }
  }
  return any ? out : null
}
