/**
 * Worlds at the edges of what a player can choose, run through the whole
 * build (plates, history, climate, water, almanac) on a coarse grid. The
 * other tests check an Earth-like world against Earth's numbers; these
 * check that every allowed world builds without a crash, a NaN or a broken
 * invariant, and keep the bugs such worlds once showed from coming back.
 */
import { describe, expect, it } from 'vitest'
import { almanac } from './almanac'
import { computeClimate } from './climate'
import { GRID_LEVEL, icosphere } from './grid'
import { FRAME_MYR, history, MAX_PLATES, type Frame } from './history'
import { evaporatedShare, hydrology, type Hydrology } from './hydrology'
import { inventName } from './names'
import { DEFAULT_PARAMS, derive, type WorldParams } from './params'
import { seededRandom } from './random'
import { Gazetteer, type FrameRegions } from './regions'
import { buildWorld } from './tectonics'

const coarse = icosphere(4)
const base: WorldParams = { seed: 'Cthonia', ...DEFAULT_PARAMS }

/** Each plate's cell count. */
const plateSizes = (plate: Uint8Array, plates: number) => {
  const sizes = new Array<number>(plates).fill(0)
  for (const p of plate) sizes[p]++
  return sizes
}

/** The path to the first number in `value` that isn't finite, or null. */
function nonFinite(value: unknown, path = ''): string | null {
  if (typeof value === 'number') return Number.isFinite(value) ? null : `${path} = ${value}`
  if (ArrayBuffer.isView(value)) {
    const array = value as unknown as ArrayLike<number>
    for (let i = 0; i < array.length; i++) {
      if (!Number.isFinite(array[i])) return `${path}[${i}] = ${array[i]}`
    }
    return null
  }
  if (value && typeof value === 'object') {
    for (const [key, v] of Object.entries(value)) {
      const found = nonFinite(v, `${path}.${key}`)
      if (found) return found
    }
  }
  return null
}

/** Its water's numbers, finite apart from lake levels (NaN where there is no lake, by design). */
function waterProblem(water: Hydrology): string | null {
  for (let c = 0; c < water.lake.length; c++) {
    if (Number.isNaN(water.lakeLevel[c]) !== !water.lake[c])
      return `lakeLevel[${c}] with lake ${water.lake[c]}`
  }
  return nonFinite(
    { ...water, lakeLevel: water.lakeLevel.filter((v) => !Number.isNaN(v)) },
    'water',
  )
}

/** A world's history, climate, water and almanac, checking each frame on the way. */
function run(params: WorldParams) {
  const gazetteer = new Gazetteer(params.seed, coarse, FRAME_MYR, MAX_PLATES)
  const world = buildWorld(params, coarse)
  let last!: Frame
  let regions!: FrameRegions
  for (const frame of history(world)) {
    expect(frame.plates.length).toBeLessThanOrEqual(MAX_PLATES)
    for (const p of frame.plate) expect(p).toBeLessThan(frame.plates.length)
    for (const c of frame.crust) expect(c === 0 || c === 1).toBe(true)
    expect(nonFinite(frame, `frame ${frame.ma}`)).toBeNull()
    // Hotspots are fixed in the mantle.
    if (last) expect(frame.hotspots).toEqual(last.hotspots)
    last = frame
    regions = gazetteer.add(frame)
  }
  const { radiusKm } = derive(params)
  const climate = computeClimate(last, coarse, params)
  const water = hydrology(coarse, last.elevation, climate.rain, climate.evaporation, radiusKm)
  const facts = almanac(coarse, last, radiusKm, regions, params.seed, climate, water)
  return { world, last, climate, water, facts }
}

describe('plates at the start', () => {
  it('each start from a cell of their own, so none is left empty', () => {
    // 24 plates on 642 cells: about a third of worlds would draw two plates
    // into one cell, leaving the second with no ground at all.
    const tiny = icosphere(3)
    const random = seededRandom('crowded')
    for (let i = 0; i < 40; i++) {
      const seed = inventName(random)
      const world = buildWorld({ ...base, seed, plates: 24 }, tiny)
      expect(
        plateSizes(world.plate, 24).filter((n) => n === 0),
        seed,
      ).toEqual([])
    }
  })

  it('give Pothda all 24 plates it asks for on the full grid', () => {
    // The first world found that lost a plate this way.
    const world = buildWorld({ ...base, seed: 'Pothda', plates: 24 }, icosphere(GRID_LEVEL))
    expect(plateSizes(world.plate, 24).every((n) => n > 0)).toBe(true)
  })
})

describe('Budyko’s curve at its extremes', () => {
  it('evaporates between none and all of the rain, more the drier it is', () => {
    let previous = 0
    for (let e = -6; e <= 300; e += 2) {
      const share = evaporatedShare(10 ** e, 1)
      expect(share).toBeGreaterThanOrEqual(previous)
      expect(share).toBeLessThanOrEqual(1)
      previous = share
    }
    expect(previous).toBe(1)
  })

  it('evaporates all of a trace of rain, however small', () => {
    for (const rain of [1e-12, 1e-130, Number.MIN_VALUE]) {
      expect(evaporatedShare(800, rain)).toBeCloseTo(1, 9)
    }
  })

  it('tends to φ itself where it is very wet: the air takes all it can', () => {
    expect(evaporatedShare(1, 1e4) / 1e-4).toBeCloseTo(1, 6)
  })
})

describe('a tidally locked world', () => {
  // A 100-day spin at 1 AU locks; the still air on its night side once
  // turned its rain into NaN, which spread to the land around.
  const params: WorldParams = { ...base, dayHours: 2400 }
  const { climate, water, facts } = run(params)

  it('is locked', () => {
    expect(derive(params).tidallyLocked).toBe(true)
  })

  it('rains a real amount everywhere, night side too', () => {
    expect(nonFinite(climate.rain, 'rain')).toBeNull()
    expect(Math.min(...climate.rain)).toBeGreaterThanOrEqual(0)
    expect(climate.meanRain).toBeGreaterThan(0)
  })

  it('sends real amounts of water down its rivers, and into its almanac', () => {
    expect(waterProblem(water)).toBeNull()
    expect(nonFinite(facts, 'almanac')).toBeNull()
  })
}, 30_000)

describe.each<[string, Partial<WorldParams>]>([
  ['no sea at all', { waterPct: 0 }],
  ['sea everywhere', { waterPct: 100 }],
  ['the fewest plates', { plates: 4 }],
  ['the most plates', { plates: 24 }],
  ['the smallest planet (one plate)', { radiusEarths: 0.3 }],
  ['the largest planet', { radiusEarths: 1.6 }],
  ['a four-hour day on its side', { dayHours: 4, tiltDeg: 90 }],
  ['a red dwarf’s closest orbit (boiling, locked)', { star: 'M', distanceAu: 0.02 }],
  ['a white star’s farthest orbit, thin air (frozen)', { star: 'A', distanceAu: 10, air: 'thin' }],
])(
  'a world with %s',
  (_, change) => {
    const params: WorldParams = { ...base, ...change }
    const { last, climate, water, facts } = run(params)

    it('keeps every number finite, to the end of its history and in its almanac', () => {
      expect(nonFinite(climate, 'climate')).toBeNull()
      expect(waterProblem(water)).toBeNull()
      expect(nonFinite(facts, 'almanac')).toBeNull()
    })

    it('ends its history with the share of sea it was given', () => {
      const sea = last.elevation.filter((e) => e <= 0).length / coarse.count
      expect(Math.abs(sea - params.waterPct / 100)).toBeLessThan(0.02)
    })

    it('never rains or evaporates less than nothing', () => {
      expect(Math.min(...climate.rain)).toBeGreaterThanOrEqual(0)
      expect(Math.min(...climate.evaporation)).toBeGreaterThanOrEqual(0)
      expect(Math.min(...water.runoff)).toBeGreaterThanOrEqual(0)
    })
  },
  30_000,
)
