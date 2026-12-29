import { describe, expect, it } from 'vitest'
import { ZONE_CODES } from './biomes'
import { icosphere, latLonToVector } from './grid'
import { simplexNoise } from './noise'
import { DEFAULT_PARAMS, type WorldParams } from './params'
import { frameOf, MAX_PLATES, startHistory } from './history'
import { probe } from './probe'
import { seededRandom } from './random'
import { Gazetteer } from './regions'
import { rasterPlan } from './raster'
import {
  BOUNDARY,
  CRUST,
  MAX_OCEAN_AGE,
  buildWorld,
  isostaticHeight,
  oceanDepth,
  quantile,
  type World,
} from './tectonics'
import { decodeTerrarium, encodeTerrarium, mercatorLatitude } from '../map/terrarium'
import {
  detailOctaves,
  plateColorSlots,
  renderTile,
  surfaceHeight,
  worldRaster,
  type WorldRaster,
} from './tiles'

const grid = icosphere(5)
const params: WorldParams = { seed: 'Cthonia', ...DEFAULT_PARAMS }
const world = buildWorld(params, grid)

function rasterOf(w: World): WorldRaster {
  return worldRaster(
    rasterPlan(w.grid, 256, 128),
    w.grid,
    frameOf(startHistory(w), 0),
    simplexNoise(seededRandom(`${w.params.seed}/detail`)),
    plateColorSlots(w.grid.offsets, w.grid.neighbors, w.plate, w.plates.length),
  )
}

describe('building a world', () => {
  it('is deterministic', () => {
    const again = buildWorld(params, grid)
    expect(again.elevation).toEqual(world.elevation)
    expect(again.plate).toEqual(world.plate)
    expect(buildWorld({ ...params, seed: 'Thadris' }, grid).elevation).not.toEqual(world.elevation)
  })

  it('gives every cell a plate, and every plate cells', () => {
    expect(world.plates).toHaveLength(params.plates)
    const sizes = new Array(params.plates).fill(0)
    for (const p of world.plate) sizes[p]++
    expect(sizes.every((n) => n > 0)).toBe(true)
  })

  it('puts the chosen share of the surface under water', () => {
    const wet = world.elevation.filter((e) => e < 0).length / grid.count
    expect(wet).toBeCloseTo(params.waterPct / 100, 2)
    const dry = buildWorld({ ...params, waterPct: 0 }, grid)
    expect(dry.elevation.every((e) => e > 0)).toBe(true)
    const drowned = buildWorld({ ...params, waterPct: 100 }, grid)
    expect(drowned.elevation.every((e) => e < 0)).toBe(true)
  })

  it('makes the land mostly continental crust and the deep sea ocean floor', () => {
    let landContinental = 0
    let land = 0
    for (let i = 0; i < grid.count; i++) {
      if (world.elevation[i] > 0) {
        land++
        landContinental += world.crust[i]
      }
    }
    expect(landContinental / land).toBeGreaterThan(0.95)
  })

  it('ages ocean floor away from divergent boundaries, up to the oldest floor', () => {
    for (let i = 0; i < grid.count; i++) {
      if (world.crust[i] !== CRUST.oceanic) continue
      expect(world.ageMyr[i]).toBeGreaterThanOrEqual(0)
      expect(world.ageMyr[i]).toBeLessThanOrEqual(MAX_OCEAN_AGE)
      if (world.boundary[i] === BOUNDARY.divergent) expect(world.ageMyr[i]).toBe(0)
    }
    const kinds = new Set(world.boundary)
    expect(kinds).toContain(BOUNDARY.convergent)
    expect(kinds).toContain(BOUNDARY.divergent)
  })

  it('keeps a small planet in one piece (a stagnant lid)', () => {
    const small = buildWorld({ ...params, radiusEarths: 0.4 }, grid)
    expect(small.plates).toHaveLength(1)
    expect(small.plates[0].omega).toBe(0)
    expect(small.boundary.every((b) => b === BOUNDARY.none)).toBe(true)
  })
})

describe('isostasy and ocean depth', () => {
  it('sets sea level where sorting the heights would', () => {
    const random = seededRandom('levels')
    for (const n of [1, 2, 7, 1000]) {
      // Whole numbers, so many heights tie.
      const heights = Float32Array.from({ length: n }, () => Math.round(50 * random()))
      const sorted = Float32Array.from(heights).sort()
      for (const q of [0, 0.29, 0.5, 0.71, 0.999, 1]) {
        expect(quantile(heights, q)).toBe(sorted[Math.min(n - 1, Math.floor(q * n))])
      }
    }
  })

  it("floats thicker crust higher: Tibet's ~70 km crust stands ~5 km high", () => {
    expect(isostaticHeight(70)).toBeGreaterThan(4500)
    expect(isostaticHeight(70)).toBeLessThan(5500)
    expect(isostaticHeight(39)).toBeCloseTo(800, 6)
  })

  it('sinks ocean floor as it ages (GDH1), joining smoothly and levelling off', () => {
    expect(oceanDepth(0)).toBe(2600)
    expect(oceanDepth(16)).toBeCloseTo(2600 + 365 * 4, 6)
    // The two parts of the curve meet at 20 Myr.
    expect(Math.abs(oceanDepth(19.999) - oceanDepth(20))).toBeLessThan(2)
    // Old Pacific floor lies about 5.5 km deep.
    expect(oceanDepth(100)).toBeGreaterThan(5400)
    expect(oceanDepth(100)).toBeLessThan(5600)
    expect(oceanDepth(100)).toBeLessThan(oceanDepth(150))
    expect(oceanDepth(400)).toBeLessThan(5652)
  })
})

describe('tiles', () => {
  const raster = rasterOf(world)

  it('encode heights in Terrarium form', () => {
    const out = new Uint8ClampedArray(4)
    for (const m of [-6400, -1.5, 0, 0.25, 1234.5, 8848]) {
      encodeTerrarium(m, out, 0)
      expect(decodeTerrarium(out[0], out[1], out[2])).toBeCloseTo(m, 1)
    }
  })

  it('map tile rows to latitudes', () => {
    expect(mercatorLatitude(0.5)).toBeCloseTo(0, 9)
    expect(mercatorLatitude(0)).toBeCloseTo(85.0511, 3)
    expect(mercatorLatitude(1)).toBeCloseTo(-85.0511, 3)
  })

  it('add detail only once pixels are finer than the grid', () => {
    expect(detailOctaves(grid.spacing, grid.spacing)).toBe(0)
    expect(detailOctaves(grid.spacing, grid.spacing / 4)).toBe(2)
    expect(detailOctaves(grid.spacing, 1e-9)).toBe(9)
  })

  it('keep low plains dry and shallow shelves under water, however close you look', () => {
    const flat = (m: number) => ({
      ...raster,
      elevation: new Float32Array(raster.width * raster.height).fill(m),
    })
    const random = seededRandom('plains')
    for (const [m, sign] of [
      [15, 1],
      [-15, -1],
    ]) {
      const r = flat(m)
      for (let i = 0; i < 2000; i++) {
        const lat = 160 * random() - 80
        const lon = 360 * random() - 180
        const [x, y, z] = latLonToVector(lat, lon)
        expect(Math.sign(surfaceHeight(r, lat, lon, x, y, z, 9))).toBe(sign)
      }
    }
  })

  it('show plants where there is life, and bare rock where there is none', () => {
    const size = raster.width * raster.height
    const climate = {
      annual: new Float32Array(size).fill(15),
      rain: new Float32Array(size).fill(900),
      zone: new Uint8Array(size).fill(ZONE_CODES.indexOf('Cf')),
      ice: new Uint8Array(size),
      lakeLevel: new Float32Array(size).fill(NaN),
      lake: new Uint8Array(size),
    }
    const land = { ...raster, elevation: new Float32Array(size).fill(300) }
    /** The share of a tile's pixels greener than they are red or blue, and how many colours it has. */
    const look = (life: boolean) => {
      const tile = renderTile({ ...land, climate: { ...climate, life } }, 'surface', 1, 0, 0, 64)
      let green = 0
      const colors = new Set<number>()
      for (let i = 0; i < tile.length; i += 4) {
        if (tile[i + 1] > tile[i] && tile[i + 1] > tile[i + 2]) green++
        colors.add((tile[i] << 16) | (tile[i + 1] << 8) | tile[i + 2])
      }
      return { green: green / (tile.length / 4), colors: colors.size }
    }
    expect(look(true).green).toBe(1)
    expect(look(false).green).toBe(0)
    // Its rock shows: more than one kind.
    expect(look(false).colors).toBeGreaterThan(2)
  })

  it('draw the heights the panel reports', () => {
    const pixels = renderTile(raster, 'dem', 0, 0, 0, 64)
    const row = 32
    for (let px = 0; px < 64; px += 7) {
      const o = 4 * (row * 64 + px)
      const lon = ((px + 0.5) / 64) * 360 - 180
      const lat = mercatorLatitude((row + 0.5) / 64)
      const [x, y, z] = latLonToVector(lat, lon)
      const expected = surfaceHeight(raster, lat, lon, x, y, z, 0)
      expect(decodeTerrarium(pixels[o], pixels[o + 1], pixels[o + 2])).toBeCloseTo(expected, 0)
    }
    expect(renderTile(raster, 'plates', 1, 1, 0, 32)).toEqual(
      renderTile(raster, 'plates', 1, 1, 0, 32),
    )
  })
})

describe('plate colours', () => {
  it('never give neighbouring plates the same colour', () => {
    const slots = plateColorSlots(grid.offsets, grid.neighbors, world.plate, world.plates.length)
    for (let i = 0; i < grid.count; i++) {
      for (let k = grid.offsets[i]; k < grid.offsets[i + 1]; k++) {
        const a = world.plate[i]
        const b = world.plate[grid.neighbors[k]]
        if (a !== b) expect(slots[a]).not.toBe(slots[b])
      }
    }
  })
})

describe('probing a spot', () => {
  it('reports the ground under it, and its heights through time', () => {
    const raster = rasterOf(world)
    const frame = frameOf(startHistory(world), 500)
    for (const [lat, lon] of [
      [0, 0],
      [45, 120],
      [-60, -70],
    ]) {
      const p = probe([frame], 0, grid, world.radiusKm, raster, lat, lon)
      expect(p.plate).toBeLessThan(p.plateCount)
      expect(p.speedCmPerYear).toBeGreaterThanOrEqual(0)
      expect(p.speedCmPerYear).toBeLessThan(10)
      expect(p.heading).toBeGreaterThanOrEqual(0)
      expect(p.heading).toBeLessThan(360)
      expect(p.thicknessKm).toBeGreaterThan(0)
      expect(p.through.ma).toEqual([500])
      expect(p.through.elevation).toHaveLength(1)
    }
  })

  it('names where it is as the map does, by its own side of a coast', () => {
    const raster = rasterOf(world)
    const frame = frameOf(startHistory(world), 500)
    const regions = new Gazetteer(params.seed, grid, 10, MAX_PLATES).add(frame)
    const random = seededRandom('spots')
    let named = 0
    const spots = 300
    for (let i = 0; i < spots; i++) {
      const lat = 180 * (Math.asin(2 * random() - 1) / Math.PI)
      const lon = 360 * random() - 180
      const p = probe(
        [frame],
        0,
        grid,
        world.radiusKm,
        raster,
        lat,
        lon,
        undefined,
        undefined,
        regions,
      )
      const { land, range, water } = p.place
      if (p.elevation <= 0) expect(land ?? range).toBeUndefined()
      if (land) expect(['continent', 'island']).toContain(land.kind)
      if (range) expect(land).toBeDefined()
      if (water) expect(['ocean', 'sea']).toContain(water.kind)
      if (land || water) named++
    }
    // All but small islands and the smallest seas are named.
    expect(named / spots).toBeGreaterThan(0.9)
  })
})
