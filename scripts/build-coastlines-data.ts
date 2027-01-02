/**
 * Builds public/data/coastlines/: what the coastlines of other times are
 * drawn from (src/coastlines/).
 *
 *   node scripts/build-coastlines-data.ts <folder of downloads>
 *
 * The folder holds (the build says which is missing, and where it is from):
 *   etopo.tif          NOAA ETOPO 2022, 60 arc-seconds, ice surface (public domain)
 *   sealevel.tif       De Groeve et al. 2022, relative sea level, the last 26,000 years (CC BY 4.0)
 *   ice.nc             Gowan et al. 2021, PaleoMIST 1.0 at 0.25°, the last 80,000 years (CC BY 4.0)
 *   spratt2016.txt     Spratt & Lisiecki 2016, global sea level, 800,000 years
 *   miller2020.txt     Miller et al. 2020, global sea level, 66 million years
 *   netherlands/*.json the Dutch heritage agency's palaeogeographic maps (CC BY 4.0)
 *   awmc/*.shp         Ancient World Mapping Center, open water by period (ODbL 1.0)
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { fromFile } from 'geotiff'
import h5wasm from 'h5wasm/node'
import {
  heightCode,
  HIGH,
  ICE_HEIGHT,
  ICE_STEP,
  ICE_WIDTH,
  OVERVIEW_CELLS,
  SEA_HEIGHT,
  SEA_WIDTH,
  TILE_CELLS,
  TILE_DEG,
  TILE_MARGIN,
  TILE_WIDTH,
  type CoastlinesIndex,
} from '../src/coastlines/grids.ts'
import { buildMappedCoasts } from './lib/mappedCoasts.ts'
import { lakeShores } from './lib/aralSea.ts'
import { checkSha256 } from './lib/checksum.ts'

const OUT = 'public/data/coastlines'
const folder = process.argv[2]
const SOURCES: Record<string, string> = {
  'etopo.tif':
    'https://www.ngdc.noaa.gov/mgg/global/relief/ETOPO2022/data/60s/60s_surface_elev_gtif/ETOPO_2022_v1_60s_N90W180_surface.tif',
  'sealevel.tif': 'https://doi.org/10.21942/uva.20029991 (RSL_COG_band.tif)',
  'ice.nc':
    'https://doi.org/10.1594/PANGAEA.905800 (global_grid/reconstruction_0.25_degree.nc in the archive)',
  'spratt2016.txt':
    'https://www.ncei.noaa.gov/pub/data/paleo/contributions_by_author/spratt2016/spratt2016-noaa.txt',
  'miller2020.txt':
    'https://www.ncei.noaa.gov/pub/data/paleo/contributions_by_author/miller2020/miller2020rsl-noaa.txt',
  netherlands:
    'https://services.rce.geovoorziening.nl/paleogeografischekaarten/wfs (layers paleogeografie…, as GeoJSON in EPSG:4326)',
  awmc: 'https://github.com/AWMC/geodata (Physical Data/open_water_awmc_work)',
}
if (!folder) throw new Error('Usage: node scripts/build-coastlines-data.ts <folder of downloads>')
for (const [name, from] of Object.entries(SOURCES)) {
  if (!existsSync(join(folder, name))) throw new Error(`${name} is missing; it is from ${from}`)
}
const input = (name: string) => join(folder, name)

/**
 * The files the shipped data was built from. A new edition of one needs its
 * hash here, once the data built from it has been checked. (The Dutch and
 * ancient maps are plain shapes, exported anew at each download.)
 */
const SHA256 = {
  'etopo.tif': '9d27d4b8ea8e76977e2988bca667d7c8fa68b927355feffcddd6b4875a7fd08e',
  'sealevel.tif': 'd2e7f780140a1d251664240a5231e8972adc1e8097465be3f5f277de38d2a566',
  'ice.nc': 'b062ca18cf87dd86f1d266bc453c0e719eb42798cc3a87edeb4d98df82c68db1',
  'spratt2016.txt': '02f56f02f709b70ac70fe5e403326272e19b42bf34ee9b1bba3b8322e1375dc1',
  'miller2020.txt': '95edc5f53257dfb3e48f1aec24eb8483cba7b642029354af97689b091c5d8e15',
}
await Promise.all(Object.entries(SHA256).map(([name, hash]) => checkSha256(input(name), hash)))

for (const part of ['heights', 'sea', 'ice']) {
  rmSync(join(OUT, part), { recursive: true, force: true })
  mkdirSync(join(OUT, part), { recursive: true })
}
let written = 0
function writeGrid(name: string, values: Uint8Array | Int16Array) {
  const gz = gzipSync(new Uint8Array(values.buffer, values.byteOffset, values.byteLength), {
    level: 9,
  })
  writeFileSync(join(OUT, name), gz)
  written += gz.length
}

// ------------------------------------------------- today's heights

const W = 360 * TILE_CELLS
const H = 180 * TILE_CELLS
const etopo = await (await fromFile(input('etopo.tif'))).getImage()
if (etopo.getWidth() !== W || etopo.getHeight() !== H) throw new Error('Not the 60″ ETOPO grid')
const heights = (await etopo.readRasters({ interleave: true })) as unknown as Float32Array

/**
 * Today's sea: what lies below 0 m and joins the ocean. Straits narrower
 * than a cell close it off, so the seas behind them are named here.
 */
const SEAS: [string, number, number][] = [
  ['the Atlantic', 30, -40],
  ['the Black Sea', 43, 34],
  ['the Sea of Marmara', 40.8, 28],
  ['the Sea of Azov', 46, 36.5],
  ['the Baltic', 58, 20],
]
const cellAt = (lat: number, lon: number) =>
  Math.floor((90 - lat) * TILE_CELLS) * W + Math.floor((lon + 180) * TILE_CELLS)

/** Cells beside `i` (around the date line; none beyond the poles). */
function eachNeighbour(i: number, visit: (j: number) => void) {
  const col = i % W
  visit(col === 0 ? i + W - 1 : i - 1)
  visit(col === W - 1 ? i - W + 1 : i + 1)
  if (i >= W) visit(i - W)
  if (i < W * (H - 1)) visit(i + W)
}

class Stack {
  private items = new Uint32Array(1 << 16)
  length = 0
  push(i: number) {
    if (this.length === this.items.length) {
      const bigger = new Uint32Array(this.items.length * 2)
      bigger.set(this.items)
      this.items = bigger
    }
    this.items[this.length++] = i
  }
  pop() {
    return this.items[--this.length]
  }
}

const NOT_REACHED = 254
const codes = new Uint8Array(W * H).fill(NOT_REACHED)
/** Land cells by the level at which the sea first reaches them (whole metres). */
const TOP = 340
const levels = Array.from({ length: TOP }, () => new Stack())
{
  const sea = new Stack()
  for (const [name, lat, lon] of SEAS) {
    const i = cellAt(lat, lon)
    if (heights[i] >= 0) throw new Error(`${name} isn't sea at ${lat}, ${lon}`)
    if (codes[i] !== NOT_REACHED) continue
    codes[i] = heightCode(heights[i])
    sea.push(i)
    while (sea.length > 0) {
      eachNeighbour(sea.pop(), (j) => {
        if (codes[j] !== NOT_REACHED) return
        if (heights[j] < 0) {
          codes[j] = heightCode(heights[j])
          sea.push(j)
        } else if (heights[j] < TOP) {
          levels[Math.floor(heights[j])].push(j)
        }
      })
    }
  }
  // Land counts at the lowest rise that floods it from the sea: ground below
  // sea level behind dikes or hills (polders, Death Valley) at the height of
  // what keeps the sea out.
  for (let level = 0; level < TOP; level++) {
    const stack = levels[level]
    while (stack.length > 0) {
      const i = stack.pop()
      if (codes[i] !== NOT_REACHED) continue
      codes[i] = heightCode(level)
      eachNeighbour(i, (j) => {
        if (codes[j] !== NOT_REACHED || heights[j] >= TOP) return
        levels[Math.max(level, Math.floor(heights[j]))].push(j)
      })
    }
  }
  for (let i = 0; i < codes.length; i++) if (codes[i] === NOT_REACHED) codes[i] = HIGH
}

const tiles: string[] = []
for (let row = 0; row < 180 / TILE_DEG; row++) {
  for (let col = 0; col < 360 / TILE_DEG; col++) {
    const tile = new Uint8Array(TILE_WIDTH * TILE_WIDTH)
    let any = false
    for (let y = 0; y < TILE_WIDTH; y++) {
      const gy = Math.min(H - 1, Math.max(0, row * TILE_DEG * TILE_CELLS + y - TILE_MARGIN))
      for (let x = 0; x < TILE_WIDTH; x++) {
        const gx = (col * TILE_DEG * TILE_CELLS + x - TILE_MARGIN + W) % W
        const code = codes[gy * W + gx]
        tile[y * TILE_WIDTH + x] = code
        if (code !== HIGH && code !== 0) any = true
      }
    }
    if (!any) continue
    tiles.push(`${row}_${col}`)
    writeGrid(`heights/${row}_${col}.bin.gz`, differences(tile, TILE_WIDTH))
  }
}
console.log(`${tiles.length} height tiles, ${(written / 1e6).toFixed(1)} MB`)

// The whole Earth, coarser: each cell is land or sea as most of its cells are.
{
  const per = TILE_CELLS / OVERVIEW_CELLS
  const w = 360 * OVERVIEW_CELLS
  const h = 180 * OVERVIEW_CELLS
  const overview = new Uint8Array(w * h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const inside: number[] = []
      for (let gy = Math.floor(y * per); gy < (y + 1) * per; gy++)
        for (let gx = Math.floor(x * per); gx < (x + 1) * per; gx++) inside.push(codes[gy * W + gx])
      inside.sort((a, b) => a - b)
      overview[y * w + x] = inside[inside.length >> 1]
    }
  }
  writeGrid('heights/earth.bin.gz', differences(overview, w))
}

/** Each byte less the one before it in its row, which packs much smaller. */
function differences(grid: Uint8Array, width: number): Uint8Array {
  const out = new Uint8Array(grid.length)
  for (let i = 0; i < grid.length; i++) out[i] = i % width === 0 ? grid[i] : grid[i] - grid[i - 1]
  return out
}

// ------------------------------------------------- sea level against the ground

const sea = new Map<number, Int16Array>()
const decimetres = (m: number) => Math.round(m * 10)
{
  const image = await (await fromFile(input('sealevel.tif'))).getImage()
  const width = image.getWidth()
  const bands = (await image.readRasters()) as unknown as Float32Array[]
  if (bands.length !== 53 || width !== 1800) throw new Error('Not the sea levels of 53 moments')
  bands.forEach((band, b) => {
    const grid = new Int16Array(SEA_WIDTH * SEA_HEIGHT)
    for (let y = 0; y < SEA_HEIGHT; y++)
      for (let x = 0; x < SEA_WIDTH; x++)
        grid[y * SEA_WIDTH + x] = decimetres(band[y * 5 * width + ((x * 5) % width)])
    sea.set(b * 500, grid)
  })
}

const ice = new Map<number, Uint8Array>()
{
  await h5wasm.ready
  const file = new h5wasm.File(input('ice.nc'), 'r')
  const dataset = (name: string) => file.get(name) as InstanceType<typeof h5wasm.Dataset>
  const time = Array.from(dataset('time').value as Float64Array, (t) => -t)
  const slice = (name: string, k: number) =>
    dataset(name).slice([[k, k + 1], [], []]) as Float32Array
  const today = slice('base_topography', time.indexOf(0))
  if (today.length !== ICE_WIDTH * ICE_HEIGHT) throw new Error('Not the 0.25° ice reconstruction')
  time.forEach((bp, k) => {
    const thickness = slice('ice_thickness', k)
    const grid = new Uint8Array(ICE_WIDTH * ICE_HEIGHT)
    // Its rows run north from the South Pole.
    for (let y = 0; y < ICE_HEIGHT; y++)
      for (let x = 0; x < ICE_WIDTH; x++) {
        const m = thickness[(ICE_HEIGHT - 1 - y) * ICE_WIDTH + x]
        grid[y * ICE_WIDTH + x] = m > 0 ? Math.min(255, Math.ceil(m / ICE_STEP)) : 0
      }
    ice.set(bp, grid)
    // The two models differ by tens of metres around the ice sheets, so where
    // the first one ends (26,000 years ago) the time to 30,000 is a passage.
    if (bp < 30_000) return
    const base = slice('base_topography', k)
    const levels = new Int16Array(SEA_WIDTH * SEA_HEIGHT)
    for (let y = 0; y < SEA_HEIGHT; y++)
      for (let x = 0; x < SEA_WIDTH; x++) {
        const i = (ICE_HEIGHT - 1 - y * 4) * ICE_WIDTH + x * 4
        levels[y * SEA_WIDTH + x] = decimetres(today[i] - base[i])
      }
    sea.set(bp, levels)
  })
  file.close()
}
for (const [bp, grid] of sea) writeGrid(`sea/${bp}.bin.gz`, grid)
for (const [bp, grid] of ice) writeGrid(`ice/${bp}.bin.gz`, grid)

// ------------------------------------------------- the global mean, before the grids

/** Rows of a NOAA palaeoclimatology table as records. */
function table(name: string): Record<string, string>[] {
  const lines = readFileSync(input(name), 'utf8')
    .split(/\r?\n/)
    .filter((l) => l && !l.startsWith('#'))
  const names = lines[0].split('\t')
  return lines.slice(1).map((l) => {
    const cells = l.split('\t')
    return Object.fromEntries(names.map((n, i) => [n, cells[i]]))
  })
}
const mean: [number, number][] = []
for (const row of table('spratt2016.txt')) {
  const bp = Number(row.age_calkaBP) * 1000
  const m = Number(row.SeaLev_longPC1)
  if (Number.isFinite(m) && bp > 82_000) mean.push([bp, Math.round(m)])
}
{
  // Averages of 5,000 years: single samples swing by tens of metres.
  const bins = new Map<number, number[]>()
  for (const row of table('miller2020.txt')) {
    const bp = Number(row.age_calkaBP) * 1000
    const m = Number(row.sealevel)
    if (row.sealevel === undefined || !Number.isFinite(m) || bp <= 800_000 || bp > 4_010_000)
      continue
    const bin = Math.floor(bp / 5000) * 5000 + 2500
    bins.set(bin, [...(bins.get(bin) ?? []), m])
  }
  for (const [bp, values] of [...bins].sort((a, b) => a[0] - b[0]))
    mean.push([bp, Math.round(values.reduce((a, b) => a + b, 0) / values.length)])
}

const ascending = (a: number, b: number) => a - b
const index: CoastlinesIndex = {
  sea: [...sea.keys()].sort(ascending),
  ice: [...ice.keys()].sort(ascending),
  mean,
  tiles,
}
writeFileSync(join(OUT, 'index.json'), JSON.stringify(index))

// ------------------------------------------------- coasts drawn from maps

const aral = lakeShores(heights, W, TILE_CELLS)
await buildMappedCoasts(folder, join(OUT, 'mapped.json'), aral)
console.log(
  `${sea.size} sea levels, ${ice.size} ice sheets, ${mean.length} means; ${(written / 1e6).toFixed(1)} MB of grids`,
)
