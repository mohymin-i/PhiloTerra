/**
 * The geometry everything else stands on: the grid's topology and the
 * orientation `locate` relies on, sampling onto map rasters, and the heap
 * plates and ocean floor grow with. basics.test.ts checks the grid's cell
 * counts, nearest-cell walk and weight sums; these check the rest.
 */
import { describe, expect, it } from 'vitest'
import { GRID_LEVEL, icosphere, latLonToVector, locate, nearestCell, vectorToLatLon } from './grid'
import { randomUnitVector, seededRandom } from './random'
import { rasterizeNearest, rasterizeSmooth, rasterPlan, sampleIndex, sampleSmooth } from './raster'
import { Heap } from './tectonics'

const grid = icosphere(4)
const vec = (c: number): [number, number, number] => [
  grid.xyz[3 * c],
  grid.xyz[3 * c + 1],
  grid.xyz[3 * c + 2],
]
const neighboursOf = (c: number) =>
  Array.from(grid.neighbors.subarray(grid.offsets[c], grid.offsets[c + 1]))
const cross = (a: number[], b: number[]) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

describe('the grid', () => {
  it('is the ~1°, 40,962-cell sphere worlds are built on', () => {
    const world = icosphere(GRID_LEVEL)
    expect(world.count).toBe(40962)
    const degrees = (world.spacing * 180) / Math.PI
    expect(degrees).toBeGreaterThan(0.9)
    expect(degrees).toBeLessThan(1.2)
  })

  it('is a closed surface: V − E + F = 2', () => {
    const edges = grid.neighbors.length / 2
    expect(grid.count - edges + grid.triangles.length / 3).toBe(2)
  })

  it('links neighbours both ways, and every triangle’s corners to each other', () => {
    for (let c = 0; c < grid.count; c++) {
      for (const n of neighboursOf(c)) expect(neighboursOf(n)).toContain(c)
    }
    for (let f = 0; f < grid.triangles.length / 3; f++) {
      const [a, b, c] = grid.triangles.subarray(3 * f, 3 * f + 3)
      expect(neighboursOf(a)).toContain(b)
      expect(neighboursOf(b)).toContain(c)
      expect(neighboursOf(c)).toContain(a)
    }
  })

  it('lists each triangle under each of its corners', () => {
    for (let f = 0; f < grid.triangles.length / 3; f++) {
      for (const c of grid.triangles.subarray(3 * f, 3 * f + 3)) {
        const touching = grid.cellTriangles.subarray(
          grid.triangleOffsets[c],
          grid.triangleOffsets[c + 1],
        )
        expect(Array.from(touching)).toContain(f)
      }
    }
  })

  it('turns every triangle counter-clockwise seen from outside, covering the sphere once', () => {
    let solidAngle = 0
    for (let f = 0; f < grid.triangles.length / 3; f++) {
      const [a, b, c] = Array.from(grid.triangles.subarray(3 * f, 3 * f + 3), vec)
      const triple = dot(a, cross(b, c))
      expect(triple).toBeGreaterThan(0)
      // Van Oosterom & Strackee's solid angle of a spherical triangle.
      solidAngle += 2 * Math.atan2(triple, 1 + dot(a, b) + dot(b, c) + dot(c, a))
    }
    expect(solidAngle).toBeCloseTo(4 * Math.PI, 9)
  })

  it('locates points by weights that rebuild the point itself', () => {
    const random = seededRandom('rebuild')
    for (let t = 0; t < 500; t++) {
      const p = randomUnitVector(random)
      const { cells, weights } = locate(grid, ...p, nearestCell(grid, ...p))
      const sum = [0, 1, 2].map((i) => weights.reduce((s, w, k) => s + w * vec(cells[k])[i], 0))
      const length = Math.hypot(...sum)
      // On the sphere the blend lies just inside it, along the same direction.
      for (let i = 0; i < 3; i++) expect(sum[i] / length).toBeCloseTo(p[i], 9)
    }
  })

  it('finds every cell as the nearest to itself', () => {
    for (let c = 0; c < grid.count; c++) expect(nearestCell(grid, ...vec(c))).toBe(c)
  })

  it('wraps longitudes at the antimeridian and keeps the poles', () => {
    expect(vectorToLatLon(...latLonToVector(0, 180)).lon).toBeCloseTo(180, 9)
    expect(vectorToLatLon(...latLonToVector(0, 190)).lon).toBeCloseTo(-170, 9)
    expect(vectorToLatLon(...latLonToVector(90, 0)).lat).toBeCloseTo(90, 9)
    // Rounding just past ±1 mustn't give NaN.
    expect(vectorToLatLon(0, 0, 1 + 1e-15).lat).toBe(90)
  })
})

describe('rasters', () => {
  const width = 72
  const height = 36
  const plan = rasterPlan(grid, width, height)
  /** Latitude and longitude of a sample's centre, degrees. */
  const centre = (s: number) => ({
    lat: 90 - ((Math.floor(s / width) + 0.5) * 180) / height,
    lon: -180 + (((s % width) + 0.5) * 360) / width,
  })

  it('blend a smooth field to within the grid’s error', () => {
    const z = Float32Array.from({ length: grid.count }, (_, c) => grid.xyz[3 * c + 2])
    const raster = rasterizeSmooth(plan, z)
    for (let s = 0; s < raster.length; s++) {
      expect(raster[s]).toBeCloseTo(Math.sin((centre(s).lat * Math.PI) / 180), 2)
    }
  })

  it('take categories from the nearest cell, never a blend', () => {
    const ids = Uint8Array.from({ length: grid.count }, (_, c) => c % 7)
    const raster = rasterizeNearest(plan, ids)
    for (let s = 0; s < raster.length; s++) {
      const { lat, lon } = centre(s)
      expect(raster[s]).toBe(ids[nearestCell(grid, ...latLonToVector(lat, lon))])
    }
  })

  it('sample a sample’s own value at its centre', () => {
    const values = Float32Array.from({ length: width * height }, (_, s) => s)
    for (const s of [0, 37, width - 1, width * 10 + 5, width * height - 1]) {
      const { lat, lon } = centre(s)
      expect(sampleSmooth(values, width, height, lat, lon)).toBeCloseTo(s, 3)
      expect(sampleIndex(width, height, lat, lon)).toBe(s)
    }
  })

  it('blend across the antimeridian, not around the globe', () => {
    // Longitude as a smooth loop: cos(lon) is continuous at ±180°.
    const values = Float32Array.from({ length: width * height }, (_, s) =>
      Math.cos((centre(s).lon * Math.PI) / 180),
    )
    const east = sampleSmooth(values, width, height, 10, 179.99)
    const west = sampleSmooth(values, width, height, 10, -179.99)
    expect(east).toBeCloseTo(west, 3)
    expect(east).toBeLessThan(-0.99)
    expect(sampleIndex(width, height, 10, 180)).toBe(sampleIndex(width, height, 10, -180))
  })

  it('stay inside the raster at the poles', () => {
    const values = new Float32Array(width * height).fill(1)
    expect(sampleSmooth(values, width, height, 90, 0)).toBe(1)
    expect(sampleSmooth(values, width, height, -90, 0)).toBe(1)
    expect(sampleIndex(width, height, 90, 0)).toBeLessThan(width)
    expect(sampleIndex(width, height, -90, 0)).toBeGreaterThanOrEqual(width * (height - 1))
  })
})

describe('the growth heap', () => {
  it('always gives back the cheapest entry, pushes and pops interleaved', () => {
    const random = seededRandom('heap')
    const heap = new Heap()
    const reference: [number, number][] = []
    for (let i = 0; i < 3000; i++) {
      if (random() < 0.6 || !reference.length) {
        // Whole costs, so many tie.
        const cost = Math.floor(random() * 50)
        heap.push(cost, i)
        reference.push([cost, i])
      } else {
        reference.sort((a, b) => a[0] - b[0])
        const [cost] = heap.pop()
        expect(cost).toBe(reference.shift()![0])
      }
      expect(heap.size).toBe(reference.length)
    }
    let last = -Infinity
    while (heap.size) {
      const [cost] = heap.pop()
      expect(cost).toBeGreaterThanOrEqual(last)
      last = cost
    }
  })

  it('keeps each value with its own cost', () => {
    const heap = new Heap()
    const costs = [5, 3, 9, 1, 7, 3, 0]
    costs.forEach((cost, i) => heap.push(cost, i))
    while (heap.size) {
      const [cost, i] = heap.pop()
      expect(costs[i]).toBe(cost)
    }
  })
})
