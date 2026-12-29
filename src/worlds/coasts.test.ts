/**
 * Worlds' coasts against Earth's (ETOPO heights, public/data/earth): how
 * ragged they are, measured as Mandelbrot (1967, Science 156) did, by the
 * fractal dimension Richardson's dividers give, for each ~3,000 km of coast.
 */
import { describe, expect, it } from 'vitest'
import { shoreRoughness, wearShores } from './coasts'
import { icosphere, latLonToVector, nearestCell } from './grid'
import { history, type Frame } from './history'
import { simplexNoise } from './noise'
import { DEFAULT_PARAMS } from './params'
import { seededRandom } from './random'
import { rasterPlan } from './raster'
import { buildWorld } from './tectonics'
import { data, fs } from './testData'
import { surfaceHeight, worldRaster } from './tiles'

type Vector = [number, number, number]
type Height = (lat: number, lon: number) => number

// Heights every 0.25°, 80° N to 60° S (Antarctica's shore is its ice).
const WIDTH = 1440
const ROWS = 561
const NORTH = 80

const km = (a: Vector, b: Vector) =>
  2 * 6371 * Math.asin(Math.min(1, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / 2))

/** Every coastline: the lines of sea level through the 0.25° heights (marching squares). */
function coastlines(height: Height): Vector[][] {
  const heights = new Float32Array(WIDTH * ROWS)
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < WIDTH; c++) heights[r * WIDTH + c] = height(NORTH - r / 4, c / 4 - 180)
  }
  // The grid's edges: 2k from point k to the one east of it, 2k + 1 to the one south.
  const joined = new Map<number, number[]>()
  const join = (a: number, b: number) => {
    for (const [from, to] of [
      [a, b],
      [b, a],
    ]) {
      const list = joined.get(from)
      if (list) list.push(to)
      else joined.set(from, [to])
    }
  }
  for (let r = 0; r < ROWS - 1; r++) {
    for (let c = 0; c < WIDTH; c++) {
      const k = r * WIDTH + c
      const east = r * WIDTH + ((c + 1) % WIDTH)
      const [nw, ne, sw, se] = [k, east, k + WIDTH, east + WIDTH].map((i) => heights[i] > 0)
      const crossed: number[] = []
      if (nw !== ne) crossed.push(2 * k)
      if (ne !== se) crossed.push(2 * east + 1)
      if (sw !== se) crossed.push(2 * (k + WIDTH))
      if (nw !== sw) crossed.push(2 * k + 1)
      if (crossed.length === 2) join(crossed[0], crossed[1])
      else if (crossed.length === 4) {
        join(crossed[0], crossed[nw ? 3 : 1])
        join(crossed[2], crossed[nw ? 1 : 3])
      }
    }
  }
  const point = (edge: number): Vector => {
    const k = edge >> 1
    const r = Math.floor(k / WIDTH)
    const c = k % WIDTH
    const down = edge & 1
    const a = heights[k]
    const b = heights[down ? k + WIDTH : r * WIDTH + ((c + 1) % WIDTH)]
    const t = a / (a - b)
    return latLonToVector(NORTH - (r + (down ? t : 0)) / 4, (c + (down ? 0 : t)) / 4 - 180)
  }
  const seen = new Set<number>()
  const follow = (start: number) => {
    const line: number[] = []
    for (let at: number | undefined = start; at !== undefined;) {
      at = joined.get(at)!.find((n) => !seen.has(n))
      if (at === undefined) break
      seen.add(at)
      line.push(at)
    }
    return line
  }
  const lines: Vector[][] = []
  for (const start of joined.keys()) {
    if (seen.has(start)) continue
    seen.add(start)
    const onwards = follow(start)
    lines.push([...follow(start).reverse(), start, ...onwards].map(point))
  }
  return lines
}

/** A line's length walked with dividers `step` km apart. */
function walked(line: Vector[], step: number): number {
  let steps = 0
  let at = line[0]
  for (const p of line) {
    if (km(at, p) < step) continue
    steps++
    at = p
  }
  return steps * step + km(at, line[line.length - 1])
}

/** The fractal dimension of each 3,000 km of coast, smallest first: length ∝ step^(1 − D). */
function dimensions(height: Height): number[] {
  const steps = [50, 100, 200, 400]
  const x = steps.map(Math.log)
  const meanX = x.reduce((a, b) => a + b) / x.length
  const found: number[] = []
  for (const line of coastlines(height)) {
    let from = 0
    let length = 0
    for (let i = 1; i < line.length; i++) {
      length += km(line[i - 1], line[i])
      if (length < 3000) continue
      const piece = line.slice(from, i + 1)
      const y = steps.map((s) => Math.log(walked(piece, s)))
      const slope =
        x.reduce((sum, v, j) => sum + (v - meanX) * y[j], 0) /
        x.reduce((sum, v) => sum + (v - meanX) ** 2, 0)
      found.push(1 - slope)
      from = i
      length = 0
    }
  }
  return found.sort((a, b) => a - b)
}
const at = (sorted: number[], q: number) => sorted[Math.floor(q * (sorted.length - 1))]

describe('worlds’ coasts', () => {
  const grid = icosphere(6)
  let last!: Frame
  for (const f of history(buildWorld({ seed: 'Veln', ...DEFAULT_PARAMS }, grid))) last = f
  const detail = simplexNoise(seededRandom('Veln/detail'))
  const raster = worldRaster(rasterPlan(grid, 1024, 512), grid, last, detail, new Uint8Array(64))
  const world = dimensions((lat, lon) =>
    surfaceHeight(raster, lat, lon, ...latLonToVector(lat, lon), 3),
  )
  const etopo = new Int16Array(new Uint8Array(fs.readFileSync(data('earth/elevation.bin'))).buffer)
  const earth = dimensions(
    (lat, lon) => etopo[Math.round((90 - lat) * 4) * 1441 + Math.round((lon + 180) * 4)],
  )

  it('run from smooth to ragged as Earth’s do', () => {
    // Before rock and waves shaped them, every coast was about as ragged as
    // the next: three worlds' smoothest tenth came out at 1.02–1.03 or more
    // (Earth's: 0.96) and their medians at 1.08–1.10 (1.06).
    expect(world.length).toBeGreaterThan(60)
    expect(Math.abs(at(world, 0.1) - at(earth, 0.1))).toBeLessThan(0.04)
    expect(Math.abs(at(world, 0.5) - at(earth, 0.5))).toBeLessThan(0.04)
    expect(Math.abs(at(world, 0.75) - at(earth, 0.75))).toBeLessThan(0.05)
    expect(Math.abs(at(world, 0.9) - at(earth, 0.9))).toBeLessThan(0.08)
  })
})

describe('what shapes a coast', () => {
  const grid = icosphere(4)
  const cellAt = (lat: number, lon: number) => nearestCell(grid, ...latLonToVector(lat, lon))
  const lat = Float64Array.from(
    { length: grid.count },
    (_, c) => (Math.asin(grid.xyz[3 * c + 2]) * 180) / Math.PI,
  )
  const lon = Float64Array.from(
    { length: grid.count },
    (_, c) => (Math.atan2(grid.xyz[3 * c + 1], grid.xyz[3 * c]) * 180) / Math.PI,
  )
  /** Land east of 0°, sea west of it. */
  const coast = (height: number) => Float32Array.from(lon, (l) => (l > 0 ? height : -100))
  const rock = (factor: number) => new Float32Array(grid.count).fill(factor)

  it('leaves low, soft coasts smooth, and hard, high or once icy ones ragged', () => {
    const rough = (height: number, factor: number, la: number) =>
      shoreRoughness(grid, coast(height), rock(factor))[cellAt(la, 3)]
    expect(rough(30, 2, 10)).toBeLessThan(0.1)
    expect(rough(30, 0.5, 10)).toBeGreaterThan(rough(30, 2, 10) + 0.3)
    expect(rough(1200, 2, 10)).toBeGreaterThan(rough(30, 2, 10) + 0.3)
    expect(rough(30, 0.5, 65)).toBeGreaterThan(rough(30, 0.5, 10) + 0.3)
  })

  it('wears a lone point back and fills a narrow bay on a soft coast, not on a hard one', () => {
    const point = cellAt(0, -8)
    const bay = cellAt(20, 12)
    const shaped = (factor: number) => {
      const e = coast(20)
      e[point] = 15
      e[bay] = -15
      const wet = e.filter((v) => v <= 0).length / e.length
      const before = e.slice()
      wearShores(grid, e, shoreRoughness(grid, e, rock(factor)), 100 * wet)
      return { e, before }
    }
    const soft = shaped(2).e
    const hard = shaped(0.5)
    expect(soft[point]).toBeLessThan(0)
    expect(soft[bay]).toBeGreaterThan(0)
    expect(hard.before[point] - hard.e[point]).toBeLessThan(15 - soft[point])
  })

  it('keeps the sea’s share, and leaves high ground and deep water alone', () => {
    const e = Float32Array.from(lon, (l, c) => 40 * l + 900 * Math.sin(lat[c] / 9))
    const before = e.slice()
    const share = before.filter((v) => v <= 0).length / e.length
    wearShores(grid, e, new Float32Array(grid.count), 100 * share)
    expect(e.filter((v) => v <= 0).length / e.length).toBeCloseTo(share, 2)
    const shift = e[cellAt(0, 170)] - before[cellAt(0, 170)]
    expect(Math.abs(shift)).toBeLessThan(40)
    for (let c = 0; c < grid.count; c++) {
      if (Math.abs(before[c]) > 3000) expect(e[c] - before[c]).toBeCloseTo(shift, 1)
    }
  })

  it('does nothing on a world with no sea or no land', () => {
    for (const water of [0, 100]) {
      const e = coast(20)
      wearShores(grid, e, new Float32Array(grid.count), water)
      expect(e).toEqual(coast(20))
    }
  })
})
