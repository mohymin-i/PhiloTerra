/**
 * Builds self-hosted 1991–2020 monthly climate normals (mean daily high, mean
 * daily low, monthly precipitation) on a 0.5° land grid, written as tiles
 * under public/data/climate/.
 *
 * Source: TerraClimate v1.1 (Abatzoglou et al. 2018, University of Idaho), CC
 * BY 4.0, read through its THREDDS/OPeNDAP server: the averages of its 30
 * yearly files, at the cell of its 1/30° grid on each of the app's points.
 * (Its own 1991–2020 files have only January filled in, as of December 2026.)
 * Computing normals live from Open-Meteo would cost about 235 API calls per
 * place, so we precompute once instead.
 *
 * The app ships the edition before v1.1 (public domain, CC0), which the
 * server no longer has, and v1.1 is further from the truth. Against the WMO's
 * 1991–2020 station normals (~2,100 stations below 800 m, December 2026) its
 * highs miss by 1.6 °C on average (the shipped ones by 0.85), its lows by 1.3
 * (0.9), and its rain adds up to 14% too much (0.3%). So this writes to a
 * folder of your choice, to compare a later edition before replacing anything;
 * one that is used needs its credit (CC BY 4.0).
 *
 * v1.1 also ends at 81.5° N and 56.5° S: beyond, the shipped cells are copied.
 *
 *   node scripts/build-climate-normals.ts <new folder>            (~6 min)
 */
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fetchWithRetry } from './lib/fetchRetry.ts'

const SOURCE = 'https://thredds.northwestknowledge.net/thredds/dodsC/TERRACLIMATE_ALL/data'
const SHIPPED = join(import.meta.dirname, '..', 'public', 'data', 'climate')
const OUT = process.argv[2]
if (!OUT || existsSync(OUT))
  throw new Error(
    'Name a new folder to write to: node scripts/build-climate-normals.ts <new folder>',
  )
const FIRST_YEAR = 1991
const YEARS = 30
/** Requests at a time: the server takes ~13 s over each. */
const AT_ONCE = 3

/** The app's grid (src/data/climate.ts): points every 0.5° from this one, south and east. */
const LAT0 = 89.97916666666667
const LON0 = -179.97916666666666
const STEP = 0.5
const ROWS = 360
const COLS = 720
/** Farthest a source cell's middle may lie from the point it stands for, in degrees. */
const OFF = 0.02
/** Cells per tile side: 20 cells of 0.5° = 10°. */
const TILE_CELLS = 20

/**
 * Each variable's unit, and the range a month can lie in on Earth, with room
 * to spare: anything beyond it isn't climate, so the build stops.
 */
const VARS = {
  tmax: { unit: 'degC', min: -80, max: 60 },
  tmin: { unit: 'degC', min: -90, max: 50 },
  ppt: { unit: 'mm', min: 0, max: 10_000 },
} as const
type Var = keyof typeof VARS

const fileOf = (v: Var, year: number) => `${SOURCE}/TerraClimate_${v}_${year}.nc`

/** The numbers of one of the source's axes, degrees at the middle of each cell. */
async function axis(name: 'lat' | 'lon'): Promise<number[]> {
  const text = await (await fetchWithRetry(`${fileOf('tmax', FIRST_YEAR)}.ascii?${name}`)).text()
  const values = text.match(/^-?\d[-\d.E, \n]*$/m)?.[0]
  if (!values) throw new Error(`No ${name} axis in the answer: ${text.slice(0, 200)}`)
  return values.split(',').map(Number)
}

/** Which source cells to take: the first, how many apart, the last; and the app's row or column of the first. */
interface Sampling {
  first: number
  stride: number
  last: number
  at: number
  count: number
}

/**
 * The source cells at the app's points `from` + `step` × 0, 1, 2…, as far as
 * the source reaches. Throws if they don't fall on one: the source has
 * changed its grid before.
 */
function sampling(name: string, source: number[], from: number, step: number, points: number) {
  const size = (source.at(-1)! - source[0]) / (source.length - 1)
  const stride = Math.round(step / size)
  const cells = Array.from({ length: points }, (_, i) => ({
    i,
    cell: Math.round((from + i * step - source[0]) / size),
  })).filter(({ cell }) => cell >= 0 && cell < source.length)
  cells.forEach(({ i, cell }, k) => {
    if (cell !== cells[0].cell + k * stride || !(Math.abs(source[cell] - from - i * step) < OFF))
      throw new Error(
        `The source's ${name} axis doesn't match the app's grid at ${from + i * step}°`,
      )
  })
  if (cells.length === 0) throw new Error(`The source's ${name} axis misses the app's grid`)
  const s: Sampling = {
    first: cells[0].cell,
    stride,
    last: cells.at(-1)!.cell,
    at: cells[0].i,
    count: cells.length,
  }
  return s
}

const lats = sampling('lat', await axis('lat'), LAT0, -STEP, ROWS)
const lons = sampling('lon', await axis('lon'), LON0, STEP, COLS)
if (lons.count !== COLS) throw new Error("The source doesn't go all the way round the Earth")
console.log(`rows ${lats.at} to ${lats.at + lats.count - 1} of ${ROWS}`)

/** How a file packs a variable's values into integers. */
async function packing(v: Var, year: number) {
  const text = await (await fetchWithRetry(`${fileOf(v, year)}.das`)).text()
  const attributes = text.match(new RegExp(`^ {4}${v} \\{([^}]*)\\}`, 'm'))?.[1] ?? ''
  const read = (name: string) => {
    const value = attributes.match(new RegExp(`\\b${name} "?([^";]+)"?;`))?.[1]
    if (value === undefined) throw new Error(`${v} ${year}: no ${name}`)
    return value
  }
  if (read('units') !== VARS[v].unit) throw new Error(`${v} ${year}: in ${read('units')}`)
  return {
    scale: Number(read('scale_factor')),
    offset: Number(read('add_offset')),
    fill: Number(read('_FillValue')),
  }
}

/** The sums of a variable over the years, and how many went into each, by month and cell. */
const sums = Object.fromEntries(
  Object.keys(VARS).map((v) => [
    v,
    { total: new Float64Array(12 * ROWS * COLS), years: new Uint8Array(12 * ROWS * COLS) },
  ]),
) as Record<Var, { total: Float64Array; years: Uint8Array }>

/** Adds a year of a variable to its sums. */
async function addYear(v: Var, year: number): Promise<void> {
  const { scale, offset, fill } = await packing(v, year)
  const { min, max } = VARS[v]
  const range = (s: Sampling) => `[${s.first}:${s.stride}:${s.last}]`
  const url = `${fileOf(v, year)}.ascii?${v}[0:1:11]${range(lats)}${range(lons)}`
  const text = await (await fetchWithRetry(url)).text()
  let rows = 0
  for (const line of text.split('\n')) {
    const match = line.match(/^\[(\d+)\]\[(\d+)\], (.*)$/)
    if (!match) continue
    const r = lats.at + Number(match[2])
    const cells = match[3].split(', ')
    if (cells.length !== COLS)
      throw new Error(`${v} ${year}, row ${r}: expected ${COLS} columns, got ${cells.length}`)
    const from = (Number(match[1]) * ROWS + r) * COLS
    cells.forEach((s, c) => {
      const raw = Number(s)
      if (raw === fill) return
      const value = raw * scale + offset
      if (!(value >= min && value <= max))
        throw new Error(`${v} ${year}, row ${r}, column ${c}: ${s} (${value}) can't be right`)
      sums[v].total[from + c] += value
      sums[v].years[from + c]++
    })
    rows++
  }
  if (rows !== 12 * lats.count)
    throw new Error(`${v} ${year}: expected ${12 * lats.count} rows, got ${rows}`)
  console.log(`${v} ${year}`)
}

const jobs = (Object.keys(VARS) as Var[]).flatMap((v) =>
  Array.from({ length: YEARS }, (_, i) => () => addYear(v, FIRST_YEAR + i)),
)
await Promise.all(
  Array.from({ length: AT_ONCE }, async () => {
    for (let job = jobs.shift(); job; job = jobs.shift()) await job()
  }),
)

/** Cell → [12 highs ×10, 12 lows ×10, 12 precip mm], integers to keep files small. */
const tiles = new Map<string, Record<string, number[]>>()
function add(r: number, c: number, values: number[]) {
  const key = `${Math.floor(r / TILE_CELLS)}_${Math.floor(c / TILE_CELLS)}`
  const tile = tiles.get(key) ?? {}
  tile[`${r}_${c}`] = values
  tiles.set(key, tile)
}

let cells = 0
for (let r = lats.at; r < lats.at + lats.count; r++) {
  for (let c = 0; c < COLS; c++) {
    const months = (v: Var, by: number) =>
      Array.from({ length: 12 }, (_, m) => {
        const i = (m * ROWS + r) * COLS + c
        const n = sums[v].years[i]
        // At sea there are none; a gap on land would skew the average.
        if (n !== 0 && n !== YEARS)
          throw new Error(`${v}, month ${m + 1}, cell ${r}_${c}: only ${n} of ${YEARS} years`)
        return n === 0 ? null : Math.round((sums[v].total[i] / YEARS) * by)
      })
    const values = [...months('tmax', 10), ...months('tmin', 10), ...months('ppt', 1)]
    if (values.every((x) => x === null)) continue
    if (values.some((x) => x === null)) throw new Error(`Cell ${r}_${c} has gaps`)
    add(r, c, values as number[])
    cells++
  }
}

let kept = 0
const shipped = async (name: string) =>
  JSON.parse(await readFile(join(SHIPPED, `${name}.json`), 'utf8')) as unknown
let before = 0
for (const key of (await shipped('index')) as string[]) {
  for (const [cell, values] of Object.entries((await shipped(key)) as Record<string, number[]>)) {
    const [r, c] = cell.split('_').map(Number)
    if (r >= lats.at && r < lats.at + lats.count) {
      before++
      continue
    }
    add(r, c, values)
    kept++
  }
}
if (kept === 0) throw new Error('The shipped cells beyond the source are gone: restore them')
if (cells < before * 0.9) throw new Error(`Only ${cells} land cells, where ${before} are shipped`)

await mkdir(OUT, { recursive: true })
for (const [key, tile] of tiles) await writeFile(join(OUT, `${key}.json`), JSON.stringify(tile))
await writeFile(join(OUT, 'index.json'), JSON.stringify([...tiles.keys()].sort()))
console.log(
  `wrote ${cells} land cells, and ${kept} kept beyond them, in ${tiles.size} tiles to ${OUT}`,
)
