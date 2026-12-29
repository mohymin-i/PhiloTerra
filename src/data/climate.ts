/**
 * Self-hosted 1991–2020 climate normals (TerraClimate, CC0) on a 0.5° land
 * grid, built by scripts/build-climate-normals.ts. Zero API calls.
 */
import { DAY, fetchJson } from '../lib/fetcher'
import { wrapLongitude } from '../lib/geo'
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

/** The grid's points around a place, its own and the eight about it, nearest first. */
export function cellsAround(lat: number, lon: number): [number, number][] {
  const [r, c] = cellFor(lat, lon)
  // A degree of longitude is shorter the nearer the poles.
  const shrink = Math.cos((lat * Math.PI) / 180)
  const cells: { cell: [number, number]; distance: number }[] = []
  for (const row of [r - 1, r, r + 1]) {
    if (row < 0 || row >= ROWS) continue
    for (const col of [c - 1, c, c + 1]) {
      const north = LAT0 - row * STEP - lat
      const east = wrapLongitude(LON0 + col * STEP - lon) * shrink
      cells.push({ cell: [row, mod(col, COLS)], distance: Math.hypot(north, east) })
    }
  }
  return cells.sort((a, b) => a.distance - b.distance).map((x) => x.cell)
}

/** Normals for the nearest land cell (looking one cell around, for coasts); null at sea. */
export async function climateNormals(lat: number, lon: number): Promise<MonthlyNormal[] | null> {
  for (const [r, c] of cellsAround(lat, lon)) {
    const values = await cell(r, c)
    if (values) return decode(values)
  }
  return null
}
