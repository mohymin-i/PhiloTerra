/**
 * Builds self-hosted 1991–2020 monthly climate normals (mean daily high, mean
 * daily low, monthly precipitation) on a 0.5° land grid, written as tiles
 * under public/data/climate/.
 *
 * Source: TerraClimate (Abatzoglou et al. 2018, University of Idaho), public
 * domain (CC0). Read through its THREDDS/OPeNDAP server, sampling every 12th
 * cell of the 1/24° grid. Computing normals live from Open-Meteo would cost
 * about 235 API calls per place, so we precompute once instead.
 *
 *   node scripts/build-climate-normals.ts
 */
import { mkdir, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fetchWithRetry } from './lib/fetchRetry.ts'

const BASE =
  'https://thredds.northwestknowledge.net/thredds/dodsC/TERRACLIMATE_ALL/climatology/TerraClimate_19912020'
const OUT = join(import.meta.dirname, '..', 'public', 'data', 'climate')

const SRC_ROWS = 4320
const SRC_COLS = 8640
const STRIDE = 12
const ROWS = SRC_ROWS / STRIDE // 360
const COLS = SRC_COLS / STRIDE // 720
/** Cells per tile side: 20 cells of 0.5° = 10°. */
const TILE_CELLS = 20

/**
 * Packed integer → physical value (from the dataset's attributes), and the
 * range a monthly mean can lie in on Earth (°C, mm), with room to spare:
 * anything beyond it isn't climate, so the build stops.
 */
const VARS = {
  tmax: { scale: 0.1, offset: -73, fill: -32768, min: -80, max: 60 },
  tmin: { scale: 0.1, offset: -73, fill: -32768, min: -90, max: 50 },
  ppt: { scale: 0.1, offset: 0, fill: -2147483648, min: 0, max: 5000 },
} as const
type Var = keyof typeof VARS

/** One month of one variable as a ROWS×COLS grid (NaN = no data / ocean). */
async function month(v: Var, m: number): Promise<Float32Array> {
  const url = `${BASE}_${v}.nc.ascii?${v}[${m}:1:${m}][0:${STRIDE}:${SRC_ROWS - 1}][0:${STRIDE}:${SRC_COLS - 1}]`
  const text = await (await fetchWithRetry(url)).text()
  const { scale, offset, fill, min, max } = VARS[v]
  const grid = new Float32Array(ROWS * COLS).fill(NaN)
  let rows = 0
  for (const line of text.split('\n')) {
    const match = line.match(/^\[0\]\[(\d+)\], (.*)$/)
    if (!match) continue
    const r = Number(match[1])
    match[2].split(', ').forEach((s, c) => {
      const raw = Number(s)
      if (raw === fill) return
      const value = raw * scale + offset
      if (!(value >= min && value <= max))
        throw new Error(`${v} month ${m}, row ${r}, column ${c}: ${s} (${value}) can't be right`)
      grid[r * COLS + c] = value
    })
    rows++
  }
  if (rows !== ROWS) throw new Error(`${v} month ${m}: expected ${ROWS} rows, got ${rows}`)
  return grid
}

const grids: Record<Var, Float32Array[]> = { tmax: [], tmin: [], ppt: [] }
for (const v of Object.keys(VARS) as Var[]) {
  for (let m = 0; m < 12; m++) {
    grids[v].push(await month(v, m))
    console.log(`${v} month ${m + 1} done`)
  }
}

/** Cell → [12 highs ×10, 12 lows ×10, 12 precip mm], integers to keep files small. */
const tiles = new Map<string, Record<string, number[]>>()
let cells = 0
for (let r = 0; r < ROWS; r++) {
  for (let c = 0; c < COLS; c++) {
    const i = r * COLS + c
    if (Number.isNaN(grids.tmax[0][i]) || Number.isNaN(grids.ppt[0][i])) continue
    const values = [
      ...grids.tmax.map((g) => Math.round(g[i] * 10)),
      ...grids.tmin.map((g) => Math.round(g[i] * 10)),
      ...grids.ppt.map((g) => Math.round(g[i])),
    ]
    if (values.some((x) => !Number.isFinite(x))) continue
    const key = `${Math.floor(r / TILE_CELLS)}_${Math.floor(c / TILE_CELLS)}`
    const tile = tiles.get(key) ?? {}
    tile[`${r}_${c}`] = values
    tiles.set(key, tile)
    cells++
  }
}

await rm(OUT, { recursive: true, force: true })
await mkdir(OUT, { recursive: true })
for (const [key, tile] of tiles) await writeFile(join(OUT, `${key}.json`), JSON.stringify(tile))
await writeFile(join(OUT, 'index.json'), JSON.stringify([...tiles.keys()].sort()))
console.log(`wrote ${cells} land cells in ${tiles.size} tiles to ${OUT}`)
