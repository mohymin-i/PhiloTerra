/**
 * Names on the map for each moment of a world's history: its continents
 * and bigger islands, its oceans and seas, its mountain ranges and its
 * plates. A region keeps its name from frame to frame as it drifts, grows,
 * joins another or splits. It is followed the way storms are tracked from
 * one weather map to the next: each region takes over the name of the one
 * in the frame before that it overlaps most, once that one has been moved
 * on with its plate.
 *
 * Where the regions lie is geometry, not physics:
 * - land: each stretch above the sea, a continent from 1% of the surface;
 * - water: the sea, split into basins where it narrows between coasts
 *   (the watershed of the distance from land, the way image analysis
 *   splits touching shapes: Beucher & Lantuéjoul 1979), an ocean from 1.5%;
 * - ranges: each stretch of continental crust with a mountain root
 *   (landforms.ts).
 */
import type { Grid } from './grid'
import { nearestCell } from './grid'
import type { Frame } from './history'
import { mountainous } from './landforms'
import { inventName, plateName } from './names'
import { seededRandom } from './random'
import { Heap } from './tectonics'

export type RegionFamily = 'land' | 'water' | 'range'
export type RegionKind = 'continent' | 'island' | 'ocean' | 'sea' | 'range' | 'plate'
export const REGION_FAMILIES: readonly RegionFamily[] = ['land', 'water', 'range']

export interface Region {
  kind: RegionKind
  /** Its identity through the history, which its name comes from (a plate's number for plates). */
  id: number
  /** As shown: "Thadris", "the Thadris Ocean" without "the". */
  name: string
  /** Where its label goes: its cell farthest from its edge. */
  cell: number
  /** Its share of the planet's surface. */
  share: number
}

export interface FrameRegions {
  /** The named regions of each family, biggest first. */
  land: Region[]
  water: Region[]
  range: Region[]
  /** Each cell's region of each family, as 1 + its place in that family's list, or 0 for none. */
  member: Record<RegionFamily, Uint8Array>
}

/**
 * Smallest share of the surface that is a continent: Earth's smallest,
 * Australia, is 1.5%, and its biggest island, Greenland, 0.43%.
 */
const CONTINENT_MIN = 0.01
/** Smallest island named: ~0.05% of Earth's surface is Sumatra's or Honshu's size. */
const ISLAND_MIN = 0.0005
/**
 * Smallest share of the surface that is an ocean: Earth's smallest, the
 * Arctic, is 3%, and its biggest seas (the Philippine and Coral Seas) ~1%.
 */
const OCEAN_MIN = 0.015
/** Smallest sea named: the Black Sea and the Red Sea are ~0.09% of Earth's surface. */
export const SEA_MIN = 0.001
/** Smallest range named: the Alps cover ~0.04% of Earth's surface. */
const RANGE_MIN = 0.0003
/**
 * Two basins of the sea join where the water between them is at least
 * this share as far from land as the smaller one is at its middle. A
 * cartographic choice: on Earth's own map, straits and narrows between
 * its oceans come out at up to 0.57 and open water at over 0.95, and any
 * value between splits it into the Pacific, the Atlantic and the Indian
 * Oceans and its seas (regions.test.ts).
 */
const BASIN_JOIN = 0.75
/**
 * A region takes over the name of one in the frame before when at least
 * this share of the smaller of the two overlaps (tuned: low enough to
 * follow an island moved a little off its predicted place).
 */
const MATCH_MIN = 0.3
/** Most named regions of a family in a frame (cell memberships are bytes). */
const MAX_REGIONS = 255

/** For each region, the cells, its size, and the cell farthest from its edge. */
interface Parts {
  /** Each cell's part (−1 for none). */
  of: Int32Array
  sizes: number[]
  centres: number[]
}

/**
 * Each cell's straight-line distance (on the unit sphere) to the nearest
 * cell with another label, carrying each cell's nearest one outwards from
 * the edges (Danielsson 1980's way, on the grid). Cells labelled `skip`
 * are left out; where no cell has another label, the distance is Infinity.
 */
export function distanceFromEdge(grid: Grid, label: Int32Array, skip?: number): Float64Array {
  const { count, xyz, offsets, neighbors } = grid
  // Squared distances while searching (the same order, and no square roots).
  const dist = new Float64Array(count).fill(Infinity)
  const source = new Int32Array(count).fill(-1)
  const chord = (a: number, b: number) => {
    const dx = xyz[3 * a] - xyz[3 * b]
    const dy = xyz[3 * a + 1] - xyz[3 * b + 1]
    const dz = xyz[3 * a + 2] - xyz[3 * b + 2]
    return dx * dx + dy * dy + dz * dz
  }
  const heap = new Heap()
  for (let c = 0; c < count; c++) {
    if (label[c] === skip) continue
    for (let k = offsets[c]; k < offsets[c + 1]; k++) {
      const n = neighbors[k]
      if (label[n] === label[c]) continue
      const d = chord(c, n)
      if (d < dist[c]) {
        dist[c] = d
        source[c] = n
      }
    }
    if (source[c] >= 0) heap.push(dist[c], c)
  }
  while (heap.size) {
    const [d, c] = heap.pop()
    if (d > dist[c]) continue
    for (let k = offsets[c]; k < offsets[c + 1]; k++) {
      const n = neighbors[k]
      if (label[n] !== label[c]) continue
      const dn = chord(n, source[c])
      if (dn < dist[n]) {
        dist[n] = dn
        source[n] = source[c]
        heap.push(dn, n)
      }
    }
  }
  for (let c = 0; c < count; c++) dist[c] = Math.sqrt(dist[c])
  return dist
}

/** The connected stretches of cells with `inside` set (their centres still to find). */
function connected(grid: Grid, inside: (c: number) => boolean): Parts {
  const { count, offsets, neighbors } = grid
  const of = new Int32Array(count).fill(-1)
  const sizes: number[] = []
  const stack: number[] = []
  for (let start = 0; start < count; start++) {
    if (of[start] >= 0 || !inside(start)) continue
    const part = sizes.length
    let size = 0
    of[start] = part
    stack.push(start)
    while (stack.length) {
      const c = stack.pop()!
      size++
      for (let k = offsets[c]; k < offsets[c + 1]; k++) {
        const n = neighbors[k]
        if (of[n] < 0 && inside(n)) {
          of[n] = part
          stack.push(n)
        }
      }
    }
    sizes.push(size)
  }
  return { of, sizes, centres: [] }
}

/** Each part's cell farthest from its edge (the first such cell, on a tie). */
function findCentres(parts: Parts, dist: Float64Array): void {
  const centres = new Array<number>(parts.sizes.length).fill(-1)
  parts.of.forEach((part, c) => {
    if (part >= 0 && (centres[part] < 0 || dist[c] > dist[centres[part]])) centres[part] = c
  })
  parts.centres = centres
}

/**
 * The cells for which `inside` holds, from the farthest from an edge in:
 * sorted as numbers (each its distance, rounded to ~1 m on an Earth-sized
 * world, times the count, plus the cell), much faster than with a comparison.
 */
function farthestFirst(count: number, inside: (c: number) => boolean, dist: Float64Array) {
  const keys: number[] = []
  for (let c = 0; c < count; c++) {
    if (!inside(c)) continue
    const d = Number.isFinite(dist[c]) ? Math.round(dist[c] * 1e7) : 2e7
    keys.push(d * count + c)
  }
  const sorted = Float64Array.from(keys).sort()
  const order = new Int32Array(sorted.length)
  for (let i = 0; i < sorted.length; i++) order[i] = sorted[sorted.length - 1 - i] % count
  return order
}

/**
 * The sea's basins: the cells taken from the farthest from land inwards,
 * each joining the basin of a neighbour already taken, or starting one.
 * Where two basins meet, they join if the water there is nearly as far
 * from land as the smaller one's middle (an open stretch, not a strait),
 * or if the smaller is too small to name.
 */
function basins(grid: Grid, sea: (c: number) => boolean, dist: Float64Array, minCells: number) {
  const { count, offsets, neighbors } = grid
  const order = farthestFirst(count, sea, dist)
  const label = new Int32Array(count).fill(-1)
  const parent: number[] = []
  const peak: number[] = []
  const size: number[] = []
  const find = (r: number) => {
    while (parent[r] !== r) r = parent[r] = parent[parent[r]]
    return r
  }
  const deeper = (a: number, b: number) =>
    dist[peak[a]] > dist[peak[b]] || (dist[peak[a]] === dist[peak[b]] && peak[a] < peak[b])
  for (const c of order) {
    let main = -1
    for (let k = offsets[c]; k < offsets[c + 1]; k++) {
      const n = neighbors[k]
      if (label[n] < 0) continue
      const r = find(label[n])
      if (r === main) continue
      if (main < 0) {
        main = r
        continue
      }
      const [hi, lo] = deeper(r, main) ? [r, main] : [main, r]
      if (dist[c] >= BASIN_JOIN * dist[peak[lo]] || size[lo] < minCells) {
        parent[lo] = hi
        size[hi] += size[lo]
      }
      main = hi
    }
    if (main < 0) {
      main = parent.length
      parent.push(main)
      peak.push(c)
      size.push(0)
    }
    label[c] = main
    size[main]++
  }
  const index = new Map<number, number>()
  const parts: Parts = { of: new Int32Array(count).fill(-1), sizes: [], centres: [] }
  for (const c of order) {
    const r = find(label[c])
    let i = index.get(r)
    if (i === undefined) {
      i = parts.sizes.length
      index.set(r, i)
      parts.sizes.push(0)
      parts.centres.push(peak[r])
    }
    parts.of[c] = i
    parts.sizes[i]++
  }
  return parts
}

/** Where a cell's ground is after `myr` million years on its plate. */
function moved(grid: Grid, frame: Frame, cell: number, myr: number): number {
  const { pole, omega } = frame.plates[frame.plate[cell]]
  const angle = omega * myr
  if (!angle) return cell
  const { xyz } = grid
  const [x, y, z] = [xyz[3 * cell], xyz[3 * cell + 1], xyz[3 * cell + 2]]
  const [kx, ky, kz] = pole
  // Rodrigues' rotation about the plate's pole.
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)
  const dot = (kx * x + ky * y + kz * z) * (1 - cos)
  return nearestCell(
    grid,
    x * cos + (ky * z - kz * y) * sin + kx * dot,
    y * cos + (kz * x - kx * z) * sin + ky * dot,
    z * cos + (kx * y - ky * x) * sin + kz * dot,
    cell,
  )
}

/**
 * Follows a world's regions through its history: give it the frames in
 * order, and it names each frame's regions, carrying names on from the
 * frame before.
 */
export class Gazetteer {
  readonly frames: FrameRegions[] = []
  private previous: Frame | null = null
  private names = new Map<string, string>()
  private used: Set<string>
  private nextId: Record<RegionFamily, number> = { land: 1, water: 1, range: 1 }
  private seed: string
  private grid: Grid
  private frameMyr: number

  /**
   * `frameMyr`: million years between frames; `maxPlates`: plates the
   * history can number, whose names regions don't take.
   */
  constructor(seed: string, grid: Grid, frameMyr: number, maxPlates: number) {
    this.seed = seed
    this.grid = grid
    this.frameMyr = frameMyr
    this.used = new Set([seed])
    for (let p = 0; p < maxPlates; p++) this.used.add(plateName(seed, p))
  }

  /** Names the regions of the history's next frame. */
  add(frame: Frame): FrameRegions {
    const { grid } = this
    const { count } = grid
    const land = connected(grid, (c) => frame.elevation[c] > 0)
    // Islands too small to name don't split the sea: its basins are the
    // water between named land, and they hold those islands.
    const named = new Int32Array(count)
    for (let c = 0; c < count; c++) {
      named[c] = land.of[c] >= 0 && land.sizes[land.of[c]] >= ISLAND_MIN * count ? 1 : 0
    }
    const shore = distanceFromEdge(grid, named)
    findCentres(land, shore)
    const high = (c: number) => mountainous(frame, c, frame.elevation[c])
    const range = connected(grid, high)
    const roots = new Int32Array(count)
    for (let c = 0; c < count; c++) roots[c] = range.of[c] >= 0 ? 1 : 0
    findCentres(range, distanceFromEdge(grid, roots, 0))

    const parts: Record<RegionFamily, Parts> = {
      land,
      water: basins(grid, (c) => !named[c], shore, SEA_MIN * count),
      range,
    }
    const mins: Record<RegionFamily, number> = {
      land: ISLAND_MIN,
      water: SEA_MIN,
      range: RANGE_MIN,
    }
    const regions: FrameRegions = {
      land: [],
      water: [],
      range: [],
      member: {
        land: new Uint8Array(count),
        water: new Uint8Array(count),
        range: new Uint8Array(count),
      },
    }
    const movedCells = new Int32Array(count).fill(-1)
    const movedCell = (c: number) => {
      if (movedCells[c] < 0) movedCells[c] = moved(grid, this.previous!, c, this.frameMyr)
      return movedCells[c]
    }
    for (const family of REGION_FAMILIES) {
      const { of, sizes, centres } = parts[family]
      // The parts big enough to name, biggest first.
      const big = sizes
        .map((_, i) => i)
        .filter((i) => sizes[i] >= mins[family] * count)
        .sort((a, b) => sizes[b] - sizes[a] || centres[a] - centres[b])
        .slice(0, MAX_REGIONS)
      const place = new Int32Array(sizes.length).fill(-1)
      big.forEach((part, i) => (place[part] = i))
      const ids = this.match(
        family,
        of,
        place,
        big.map((p) => sizes[p]),
        family !== 'water' ? movedCell : null,
      )
      const list = regions[family]
      big.forEach((part, i) => {
        const share = sizes[part] / count
        const id = ids[i] ?? this.nextId[family]++
        list.push({
          kind: kindOf(family, share),
          id,
          name: this.name(family, id, share),
          cell: centres[part],
          share,
        })
      })
      const member = regions.member[family]
      for (let c = 0; c < count; c++)
        if (of[c] >= 0 && place[of[c]] >= 0) member[c] = place[of[c]] + 1
    }
    this.frames.push(regions)
    this.previous = frame
    return regions
  }

  /**
   * Which region of the frame before each of this frame's named parts
   * carries on: the biggest overlaps first, each region of the frame
   * before passing its id on once.
   */
  private match(
    family: RegionFamily,
    of: Int32Array,
    place: Int32Array,
    sizes: number[],
    movedCell: ((c: number) => number) | null,
  ): (number | undefined)[] {
    const ids: (number | undefined)[] = new Array(sizes.length)
    const before = this.frames.at(-1)
    if (!before) return ids
    const member = before.member[family]
    const prior = before[family]
    const overlap = new Map<number, number>()
    for (let c = 0; c < of.length; c++) {
      if (!member[c]) continue
      const to = movedCell ? movedCell(c) : c
      const j = of[to] >= 0 ? place[of[to]] : -1
      if (j < 0) continue
      const key = (member[c] - 1) * 65536 + j
      overlap.set(key, (overlap.get(key) ?? 0) + 1)
    }
    const pairs = [...overlap].sort((a, b) => b[1] - a[1] || a[0] - b[0])
    const taken = new Set<number>()
    for (const [key, n] of pairs) {
      const [i, j] = [Math.floor(key / 65536), key % 65536]
      if (taken.has(i) || ids[j] !== undefined) continue
      const smaller = Math.min(prior[i].share * of.length, sizes[j])
      if (n < MATCH_MIN * smaller) continue
      ids[j] = prior[i].id
      taken.add(i)
    }
    return ids
  }

  /** A region's name, drawn once for its id and never given to another. */
  private name(family: RegionFamily, id: number, share: number): string {
    const key = `${family}/${id}`
    let base = this.names.get(key)
    if (!base) {
      const random = seededRandom(`${this.seed}/${key}`)
      do base = inventName(random, true)
      while (this.used.has(base))
      this.used.add(base)
      this.names.set(key, base)
    }
    const kind = kindOf(family, share)
    if (kind === 'ocean') return `${base} Ocean`
    if (kind === 'sea') return `${base} Sea`
    if (kind === 'range') return `${base} Mountains`
    return base
  }
}

/** Each plate of a frame, labelled at its cell farthest from its edges. */
export function plateRegions(grid: Grid, frame: Frame, seed: string): Region[] {
  const dist = distanceFromEdge(grid, Int32Array.from(frame.plate))
  const centre = new Int32Array(frame.plates.length).fill(-1)
  const size = new Array<number>(frame.plates.length).fill(0)
  for (let c = 0; c < grid.count; c++) {
    const p = frame.plate[c]
    size[p]++
    if (centre[p] < 0 || dist[c] > dist[centre[p]]) centre[p] = c
  }
  const plates: Region[] = []
  for (let p = 0; p < frame.plates.length; p++) {
    if (!size[p]) continue
    plates.push({
      kind: 'plate',
      id: p,
      name: `${plateName(seed, p)} Plate`,
      cell: centre[p],
      share: size[p] / grid.count,
    })
  }
  return plates
}

function kindOf(family: RegionFamily, share: number): RegionKind {
  if (family === 'land') return share >= CONTINENT_MIN ? 'continent' : 'island'
  if (family === 'water') return share >= OCEAN_MIN ? 'ocean' : 'sea'
  return 'range'
}

/** The named region of a family at a cell, or else at one next to it. */
export function regionNear(
  regions: FrameRegions,
  grid: Grid,
  family: RegionFamily,
  cell: number,
): Region | undefined {
  const member = regions.member[family]
  let m = member[cell]
  for (let k = grid.offsets[cell]; !m && k < grid.offsets[cell + 1]; k++) {
    m = member[grid.neighbors[k]]
  }
  return m ? regions[family][m - 1] : undefined
}
