/**
 * World links at their edges: basics.test.ts round-trips one world and
 * refuses a few broken fields; these check every range's ends, any valid
 * world, and the ways a number or name can be mistyped.
 */
import { describe, expect, it } from 'vitest'
import { inventName } from './names'
import { ATMOSPHERES, DEFAULT_PARAMS, RANGES, STAR_TYPES, type WorldParams } from './params'
import { randomBetween, seededRandom } from './random'
import { decodeWorld, encodeWorld } from './url'

const earth: WorldParams = { seed: 'Cthonia', ...DEFAULT_PARAMS }
/** Field positions in a link, after the version. */
const FIELD = { distanceAu: 3, radiusEarths: 4, dayHours: 5, tiltDeg: 6, waterPct: 7, plates: 9 }
const withField = (field: keyof typeof FIELD, value: string) => {
  const parts = encodeWorld(earth).split('_')
  parts[FIELD[field]] = value
  return decodeWorld(parts.join('_'))
}

describe('world links', () => {
  it('accept both ends of every range', () => {
    for (const [key, [min, max]] of Object.entries(RANGES)) {
      for (const value of [min, max]) {
        const p = { ...earth, [key]: value }
        expect(decodeWorld(encodeWorld(p))).toEqual({ params: p })
      }
    }
  })

  it('refuse a value just past either end', () => {
    expect(withField('distanceAu', '0.019')).toHaveProperty('error')
    expect(withField('distanceAu', '10.001')).toHaveProperty('error')
    expect(withField('radiusEarths', '0.299')).toHaveProperty('error')
    expect(withField('radiusEarths', '1.601')).toHaveProperty('error')
    expect(withField('dayHours', '3.999')).toHaveProperty('error')
    expect(withField('dayHours', '2400.001')).toHaveProperty('error')
    expect(withField('tiltDeg', '90.001')).toHaveProperty('error')
    expect(withField('waterPct', '100.001')).toHaveProperty('error')
    expect(withField('plates', '3')).toHaveProperty('error')
    expect(withField('plates', '25')).toHaveProperty('error')
  })

  it('say when life is switched off, and only then', () => {
    expect(encodeWorld(earth)).toBe('1_Cthonia_G_1_1_24_23.4_71_earth_12')
    const lifeless = encodeWorld({ ...earth, life: false })
    expect(lifeless).toBe('1_Cthonia_G_1_1_24_23.4_71_earth_12_lifeless')
    expect(decodeWorld(lifeless)).toEqual({ params: { ...earth, life: false } })
    for (const bad of ['_life', '_', '_dead', '_lifeless_lifeless']) {
      expect(decodeWorld(encodeWorld(earth) + bad)).toHaveProperty('error')
    }
  })

  it('refuse numbers written any other way', () => {
    for (const raw of ['1e0', '+1', '.5', '1.', ' 1', '0x1', '', 'NaN', 'Infinity', '1,5']) {
      expect(withField('distanceAu', raw)).toHaveProperty('error')
    }
  })

  it('take names of up to 24 letters, digits and hyphens', () => {
    const named = (seed: string) => decodeWorld(encodeWorld({ ...earth, seed }))
    expect(named('A')).toHaveProperty('params')
    expect(named('Veln-2')).toHaveProperty('params')
    expect(named('A'.repeat(24))).toHaveProperty('params')
    expect(named('A'.repeat(25))).toHaveProperty('error')
    for (const bad of ['-Veln', 'Ve ln', 'Véln', 'Ve_ln', 'Ve%20ln']) {
      expect(named(bad)).toHaveProperty('error')
    }
  })

  it('bring back any valid world, to the link’s three decimals', () => {
    const random = seededRandom('links')
    const pick = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)]
    const within = (key: keyof typeof RANGES) => {
      const [min, max] = RANGES[key]
      return Number(randomBetween(random, min, max).toFixed(3))
    }
    for (let i = 0; i < 300; i++) {
      const p: WorldParams = {
        seed: inventName(random),
        star: pick(STAR_TYPES),
        distanceAu: within('distanceAu'),
        radiusEarths: within('radiusEarths'),
        dayHours: within('dayHours'),
        tiltDeg: within('tiltDeg'),
        waterPct: within('waterPct'),
        air: pick(ATMOSPHERES),
        plates: Math.round(within('plates')),
        life: random() < 0.5,
      }
      expect(decodeWorld(encodeWorld(p))).toEqual({ params: p })
    }
  })

  it('write numbers without trailing zeros', () => {
    const link = encodeWorld({ ...earth, distanceAu: 1.5, dayHours: 24.25, tiltDeg: 0 })
    expect(link).toBe('1_Cthonia_G_1.5_1_24.25_0_71_earth_12')
  })
})
