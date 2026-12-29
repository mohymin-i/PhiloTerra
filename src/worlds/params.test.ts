/**
 * The physical laws behind a world's derived numbers, checked beyond the
 * Earth case basics.test.ts covers: each against a published value or the
 * scaling its formula promises.
 */
import { describe, expect, it } from 'vitest'
import {
  circulationCells,
  climateKey,
  DEFAULT_PARAMS,
  derive,
  despinYears,
  geologyKey,
  habitableZone,
  STAGNANT_LID_BELOW,
  STAR_TYPES,
  STARS,
  withClimate,
  type WorldParams,
} from './params'

const earth: WorldParams = { seed: 'Cthonia', ...DEFAULT_PARAMS }

describe('stars', () => {
  it('put the Sun’s habitable zone where Kopparapu et al. (2014) do: 0.95–1.68 AU', () => {
    const [inner, outer] = habitableZone(STARS.G)
    expect(inner).toBeCloseTo(0.95, 2)
    expect(outer).toBeCloseTo(1.68, 2)
  })

  it('move the habitable zone in for dim stars and out for bright ones', () => {
    const zones = STAR_TYPES.map((s) => habitableZone(STARS[s]))
    for (let i = 1; i < zones.length; i++) {
      expect(zones[i][0]).toBeGreaterThan(zones[i - 1][0])
      expect(zones[i][1]).toBeGreaterThan(zones[i - 1][1])
    }
    for (const [inner, outer] of zones) expect(outer).toBeGreaterThan(inner)
  })

  it('shine for less time the brighter they are, the Sun for 10 billion years', () => {
    expect(STARS.G.lifetimeGyr).toBe(10)
    const lifetimes = STAR_TYPES.map((s) => STARS[s].lifetimeGyr)
    for (let i = 1; i < lifetimes.length; i++) {
      expect(lifetimes[i]).toBeLessThan(lifetimes[i - 1])
    }
    // An A star burns out in under a billion years: too soon for a long history.
    expect(STARS.A.lifetimeGyr).toBeLessThan(1)
  })
})

describe('orbits', () => {
  it('follow Kepler’s third law: Mars’s year is 687 days', () => {
    expect(derive({ ...earth, distanceAu: 1.524 }).yearDays).toBeCloseTo(687, -1)
    // Around a red dwarf (0.44 solar masses) at 0.1 AU: √(0.001 / 0.44) years.
    expect(derive({ ...earth, star: 'M', distanceAu: 0.1 }).yearDays).toBeCloseTo(17.4, 1)
  })

  it('give Earth its 255 K equilibrium temperature, falling as 1/√distance', () => {
    expect(derive(earth).equilibriumK).toBeCloseTo(255, 0)
    expect(derive({ ...earth, distanceAu: 4 }).equilibriumK).toBeCloseTo(
      derive(earth).equilibriumK / 2,
      6,
    )
  })

  it('shrink the star in the sky with distance', () => {
    expect(derive({ ...earth, distanceAu: 2 }).starApparentSize).toBe(0.5)
    expect(derive({ ...earth, star: 'A' }).starApparentSize).toBeCloseTo(2.117, 6)
  })
})

describe('tidal locking (Gladman et al. 1996)', () => {
  const base = despinYears(earth, STARS.G)

  it('takes 64 times as long at twice the distance (a⁶)', () => {
    expect(despinYears({ ...earth, distanceAu: 2 }, STARS.G) / base).toBeCloseTo(64, 6)
  })

  it('takes half as long for a planet spinning half as fast', () => {
    expect(despinYears({ ...earth, dayHours: 48 }, STARS.G) / base).toBeCloseTo(0.5, 6)
  })

  it('takes a quarter as long around a star twice as heavy (M⋆²)', () => {
    const heavy = { ...STARS.G, mass: 2 }
    expect(despinYears(earth, heavy) / base).toBeCloseTo(0.25, 6)
  })

  it('does not depend on the planet’s size at Earth’s density', () => {
    // I ∝ M R² ∝ R⁵ cancels the R⁵ of the tide.
    for (const radiusEarths of [0.3, 0.7, 1.6]) {
      expect(despinYears({ ...earth, radiusEarths }, STARS.G) / base).toBeCloseTo(1, 6)
    }
  })

  it('locks a slow spinner at Earth’s distance, but not Earth', () => {
    expect(derive(earth).tidallyLocked).toBe(false)
    expect(derive({ ...earth, dayHours: 2400 }).tidallyLocked).toBe(true)
  })
})

describe('circulation cells (Held & Hou 1980)', () => {
  it('multiply as a planet spins faster, from one up to seven', () => {
    let previous = Infinity
    for (const dayHours of [4, 8, 12, 24, 48, 96, 240, 2400]) {
      const p = { ...earth, dayHours }
      const cells = circulationCells(p, derive(p).gravity, false)
      expect(cells).toBeGreaterThanOrEqual(1)
      expect(cells).toBeLessThanOrEqual(7)
      expect(cells).toBeLessThanOrEqual(previous)
      previous = cells
    }
    expect(circulationCells({ ...earth, dayHours: 4 }, 9.81, false)).toBeGreaterThan(3)
    expect(circulationCells({ ...earth, dayHours: 240 }, 9.81, false)).toBe(1)
  })

  it('multiply on bigger planets (Hadley width ∝ √g ÷ a, g ∝ a)', () => {
    let previous = 0
    for (const radiusEarths of [0.3, 0.6, 1, 1.6]) {
      const p = { ...earth, dayHours: 10, radiusEarths }
      const cells = circulationCells(p, derive(p).gravity, false)
      expect(cells).toBeGreaterThanOrEqual(previous)
      previous = cells
    }
  })

  it('are one, day side to night side, on a locked planet', () => {
    expect(circulationCells({ ...earth, dayHours: 4 }, 9.81, true)).toBe(1)
  })
})

describe('plate tectonics', () => {
  it('stop below the stagnant-lid size, and run from it up', () => {
    expect(derive({ ...earth, radiusEarths: STAGNANT_LID_BELOW }).tectonics).toBe('plates')
    expect(derive({ ...earth, radiusEarths: STAGNANT_LID_BELOW - 0.01 }).tectonics).toBe(
      'stagnant-lid',
    )
  })
})

describe('geology and climate settings', () => {
  const climateChanges: Partial<WorldParams>[] = [
    { star: 'K' },
    { distanceAu: 1.3 },
    { dayHours: 30 },
    { tiltDeg: 10 },
    { air: 'thick' },
  ]
  const geologyChanges: Partial<WorldParams>[] = [
    { seed: 'Thadris' },
    { radiusEarths: 1.2 },
    { waterPct: 50 },
    { plates: 8 },
  ]

  it('keep a world’s geology when only its climate settings change', () => {
    for (const change of climateChanges) {
      const p = { ...earth, ...change }
      expect(geologyKey(p)).toBe(geologyKey(earth))
      expect(climateKey(p)).not.toBe(climateKey(earth))
    }
  })

  it('keep a world’s climate key when only its geology changes', () => {
    for (const change of geologyChanges) {
      const p = { ...earth, ...change }
      expect(climateKey(p)).toBe(climateKey(earth))
      expect(geologyKey(p)).not.toBe(geologyKey(earth))
    }
  })

  it('carry climate settings over exactly, and refuse a key that isn’t one', () => {
    const other: WorldParams = {
      ...earth,
      star: 'F',
      distanceAu: 1.37,
      dayHours: 19.5,
      tiltDeg: 41.2,
      air: 'thin',
      life: false,
    }
    expect(withClimate(earth, climateKey(other))).toEqual(other)
    expect(() => withClimate(earth, 'O~1~24~23.4~earth~life')).toThrow()
    expect(() => withClimate(earth, 'G~1~24~23.4~vacuum~life')).toThrow()
    expect(() => withClimate(earth, 'G~1~24~23.4~earth')).toThrow()
    expect(() => withClimate(earth, 'G~1~24~23.4~earth~maybe')).toThrow()
  })
})
