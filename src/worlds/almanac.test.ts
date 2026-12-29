import { describe, expect, it } from 'vitest'
import { almanac, EARTH, type Almanac, type Place } from './almanac'
import { computeClimate } from './climate'
import { icosphere, latLonToVector, nearestCell } from './grid'
import { FRAME_MYR, history, MAX_PLATES, type Frame } from './history'
import { hydrology } from './hydrology'
import { DEFAULT_PARAMS, derive, type WorldParams } from './params'
import { Gazetteer, type FrameRegions } from './regions'
import { buildWorld, CRUST } from './tectonics'
import { earthHeights } from './testData'
import { RIVER_MIN } from './vectors'

const coarse = icosphere(5)
const sum = (values: number[]) => values.reduce((s, v) => s + v, 0)

/** The almanac of a generated world at the end of its history. */
function written(
  params: Partial<WorldParams> = {},
  drawn: (cell: number, elevation: number) => number = (_, e) => e,
): { a: Almanac; last: Frame } {
  const p: WorldParams = { seed: 'Cthonia', ...DEFAULT_PARAMS, ...params }
  const gazetteer = new Gazetteer(p.seed, coarse, FRAME_MYR, MAX_PLATES)
  let last!: Frame
  let regions!: FrameRegions
  for (const frame of history(buildWorld(p, coarse))) {
    last = frame
    regions = gazetteer.add(frame)
  }
  const { radiusKm } = derive(p)
  const climate = computeClimate(last, coarse, p)
  const water = hydrology(coarse, last.elevation, climate.rain, climate.evaporation, radiusKm)
  const height = (c: number) => drawn(c, last.elevation[c])
  return { a: almanac(coarse, last, radiusKm, regions, p.seed, climate, water, height), last }
}

describe('Earth’s almanac', () => {
  // Its heights with the model's climate, on the grid worlds use.
  const grid = icosphere(6)
  const n = grid.count
  const elevation = earthHeights(grid)
  const frame: Frame = {
    ma: 0,
    plates: [{ pole: [0, 0, 1], omega: 0, continentalShare: 0.4 }],
    plate: new Uint8Array(n),
    crust: Uint8Array.from(elevation, (e) => (e > -1000 ? CRUST.continental : CRUST.oceanic)),
    boundary: new Uint8Array(n),
    thicknessKm: Uint8Array.from(elevation, (e) => (e > -1000 ? 39 : 7)),
    ageMyr: new Uint16Array(n).fill(100),
    elevation,
    volcanic: new Uint8Array(n),
    rock: new Uint8Array(n),
    hotspots: [],
  }
  const params: WorldParams = { seed: 'Earth', ...DEFAULT_PARAMS }
  const regions = new Gazetteer('Earth', grid, FRAME_MYR, MAX_PLATES).add(frame)
  const climate = computeClimate(frame, grid, params)
  const water = hydrology(grid, elevation, climate.rain, climate.evaporation, 6371)
  const a = almanac(grid, frame, 6371, regions, 'Earth', climate, water)

  it('has the heights, land and area quoted for Earth', () => {
    expect(a.areaKm2 / 510.1e6).toBeCloseTo(1, 2)
    expect(a.landShare).toBeCloseTo(EARTH.landShare, 2)
    expect(Math.abs(a.highest.heightM - EARTH.highestM)).toBeLessThan(10)
    expect(Math.abs(a.deepest.heightM - EARTH.deepestM)).toBeLessThan(10)
    // Tibet, and the trenches off Japan.
    expect(a.highest.lat).toBeGreaterThan(27)
    expect(a.highest.lat).toBeLessThan(40)
    expect(a.highest.lon).toBeGreaterThan(70)
    expect(a.highest.lon).toBeLessThan(105)
    expect(a.deepest.lon).toBeGreaterThan(135)
  })

  it('has the Amazon as its biggest river, draining its real basin', () => {
    const [amazon] = a.water.rivers
    expect(Math.abs(amazon.lat)).toBeLessThan(4)
    expect(amazon.lon).toBeGreaterThan(-55)
    expect(amazon.lon).toBeLessThan(-45)
    // About 7 million km² in reality.
    expect(amazon.basinKm2).toBeGreaterThan(5.5e6)
    expect(amazon.basinKm2).toBeLessThan(8e6)
  })

  it('has about as much closed drainage as Earth, the Caspian its one inland sea', () => {
    // Estimates of the real share run from about 17 to 20% of the land.
    expect(a.water.closed).toBeGreaterThan(0.13)
    expect(a.water.closed).toBeLessThan(0.2)
    const inland = a.water.rivers.filter((r) => r.inland)
    expect(inland.length).toBeGreaterThan(0)
    for (const r of inland) {
      expect(r.lat).toBeGreaterThan(36)
      expect(r.lat).toBeLessThan(48)
      expect(r.lon).toBeGreaterThan(46)
      expect(r.lon).toBeLessThan(55)
    }
  })

  it('has every Köppen group within 10 points of its real share of the land', () => {
    for (const group of ['A', 'B', 'C', 'D', 'E'] as const) {
      expect(Math.abs(a.climate.zones[group] - EARTH.zones[group]), group).toBeLessThan(0.1)
    }
    expect(sum(Object.values(EARTH.zones))).toBeCloseTo(1, 2)
  })
})

describe('a world’s almanac', () => {
  const { a, last } = written()

  it('adds up', () => {
    // Trenches and ridges about as long as Earth's (Bird 2003; NOAA), within a factor of two.
    expect(a.boundaries.trenches).toBeGreaterThan(EARTH.trenchesKm / 2)
    expect(a.boundaries.trenches).toBeLessThan(EARTH.trenchesKm * 2)
    expect(a.boundaries.ridges).toBeGreaterThan(EARTH.ridgesKm / 2)
    expect(a.boundaries.ridges).toBeLessThan(EARTH.ridgesKm * 2)
    expect(sum(a.plates.map((p) => p.share))).toBeCloseTo(1, 6)
    expect(sum(Object.values(a.climate.zones))).toBeCloseTo(1, 6)
    expect(sum(a.continents.map((c) => c.share))).toBeLessThanOrEqual(a.landShare)
    // Seas take in the islets too small to name, so they can pass the open water by a little.
    expect(sum(a.waters.map((w) => w.share))).toBeLessThan(1 - a.landShare + 0.01)
    expect(a.water.closed).toBeGreaterThanOrEqual(0)
    expect(a.water.closed).toBeLessThanOrEqual(1)
  })

  it('lists places biggest first', () => {
    const descending = (values: number[]) =>
      expect(values).toEqual([...values].sort((x, y) => y - x))
    descending(a.continents.map((c) => c.areaKm2))
    descending(a.waters.map((w) => w.areaKm2))
    descending(a.ranges.map((r) => r.areaKm2))
    descending(a.plates.map((p) => p.share))
    descending(a.water.rivers.map((r) => r.flow))
    descending(a.water.lakes.map((l) => l.areaKm2))
    expect(a.water.rivers.every((r) => r.flow >= RIVER_MIN)).toBe(true)
  })

  it('puts places where they are', () => {
    const heightAt = (p: Place) =>
      last.elevation[nearestCell(coarse, ...latLonToVector(p.lat, p.lon))]
    expect(heightAt(a.highest)).toBe(Math.max(...last.elevation))
    expect(heightAt(a.deepest)).toBe(Math.min(...last.elevation))
    for (const c of a.continents) expect(heightAt(c)).toBeGreaterThan(0)
    for (const r of a.water.rivers) {
      expect(heightAt(r)).toBeGreaterThan(0)
      // Only a pocket of sea too small to name has none, and inland seas are bigger.
      if (r.inland) expect(r.water).toBeDefined()
    }
    for (const r of a.ranges) expect(r.highest.range).toBe(r.name)
  })

  it('goes by the heights drawn on the map', () => {
    // A range's highest cell drawn under the sea, as by a trench.
    const sunk = nearestCell(
      coarse,
      ...latLonToVector(a.ranges[0].highest.lat, a.ranges[0].highest.lon),
    )
    const drawn = written({}, (c, e) => (c === sunk ? -2500 : e)).a.ranges[0]
    expect(drawn.name).toBe(a.ranges[0].name)
    expect(drawn.highest.heightM).toBeGreaterThan(0)
    expect(drawn.highest.range).toBe(drawn.name)
  })

  it('orders its extremes of climate', () => {
    const { warmest, coldest, wettest, driest } = a.climate
    expect(warmest!.value).toBeGreaterThan(coldest!.value)
    expect(wettest!.value).toBeGreaterThan(driest!.value)
  })
})

describe('unusual worlds', () => {
  it('leads to land that is land on the map, where a ragged coast drowns a cell’s centre', () => {
    const where = (place?: Place) => nearestCell(coarse, ...latLonToVector(place!.lat, place!.lon))
    const wettest = where(written().a.climate.wettest)
    const { a, last } = written({}, (cell, e) => (cell === wettest ? -300 : e))
    const next = where(a.climate.wettest)
    expect(next).not.toBe(wettest)
    expect(last.elevation[next]).toBeGreaterThan(0)
  }, 30_000)

  it('has one plate on a planet too small for more', () => {
    expect(written({ radiusEarths: 0.4 }).a.plates).toHaveLength(1)
  })

  it('tells a boiling world and a frozen one apart', () => {
    expect(written({ distanceAu: 0.6 }).a.climate.regime).toBe('runaway')
    const { climate } = written({ distanceAu: 1.6 }).a
    expect(climate.regime).toBe('snowball')
    expect(climate.seaIce).toBeGreaterThan(0.9)
    expect(climate.zones.E).toBeGreaterThan(0.9)
  }, 30_000)
})
