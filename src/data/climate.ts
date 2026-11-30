/**
 * Self-hosted 1991–2020 climate normals (TerraClimate, CC0) on a 0.5° land
 * grid, built by scripts/build-climate-normals.ts. Zero API calls.
 */
import { DAY, fetchJson } from '../lib/fetcher'
import { clamp, mod } from '../lib/math'
import { dataUrl, loadOnce } from '../lib/selfHosted'

const LAT0 = 89.97916666666667
const LON0 = -179.97916666666666
const STEP = 0.5
const ROWS = 360
const COLS = 720
const TILE_CELLS = 20

export interface MonthlyNormal {
  month: number
  /** Mean daily high, °C. */
  high: number
  /** Mean daily low, °C. */
  low: number
  /** Mean total precipitation for the month, mm. */
  precip: number
}

type Tile = Record<string, number[]>

/** Keys of the tiles that exist (land only). */
const tileIndex = loadOnce(async () => {
  return new Set(await fetchJson<string[]>(dataUrl('climate/index.json'), { ttlMs: DAY }))
})

/** Loads the tile index ahead of the first place (see LayerDef.preload). */
export const preloadClimateIndex = () => tileIndex()

export function cellFor(lat: number, lon: number): [number, number] {
  const r = clamp(Math.round((LAT0 - lat) / STEP), 0, ROWS - 1)
  return [r, mod(Math.round((lon - LON0) / STEP), COLS)]
}

export function decode(values: number[]): MonthlyNormal[] {
  return Array.from({ length: 12 }, (_, m) => ({
    month: m,
    high: values[m] / 10,
    low: values[12 + m] / 10,
    precip: values[24 + m],
  }))
}

/** A cell's packed values, or undefined at sea. */
async function cell(r: number, c: number): Promise<number[] | undefined> {
  const key = `${Math.floor(r / TILE_CELLS)}_${Math.floor(c / TILE_CELLS)}`
  if (!(await tileIndex()).has(key)) return undefined
  const tile = await fetchJson<Tile>(dataUrl(`climate/${key}.json`), { ttlMs: 365 * DAY })
  return tile[`${r}_${c}`]
}

/** Normals for the nearest land cell (looking one cell around, for coasts); null at sea. */
export async function climateNormals(lat: number, lon: number): Promise<MonthlyNormal[] | null> {
  const [r, c] = cellFor(lat, lon)
  const exact = await cell(r, c)
  if (exact) return decode(exact)
  for (const [dr, dc] of [
    [0, 1],
    [0, -1],
    [1, 0],
    [-1, 0],
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ]) {
    const v = await cell(r + dr, mod(c + dc, COLS))
    if (v) return decode(v)
  }
  return null
}
