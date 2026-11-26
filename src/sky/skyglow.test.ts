import { describe, expect, it } from 'vitest'
import {
  artificialLightFactor,
  bortleFromValue,
  bortleInYear,
  limitForBortle,
  nightLimit,
} from './skyglow'

describe('skyglow estimate', () => {
  it('classifies sample places sensibly', () => {
    // Encoded values measured from the built grid.
    expect(bortleFromValue(0)).toBe(1) // open ocean, Sahara
    expect(bortleFromValue(7)).toBe(1) // Atacama
    expect(bortleFromValue(17)).toBe(2) // Death Valley
    expect(bortleFromValue(125)).toBe(8) // Rome
    expect(bortleFromValue(198)).toBe(9) // New York
  })

  it('maps Bortle classes to limiting magnitudes', () => {
    expect(limitForBortle(1)).toBe(7.6)
    expect(limitForBortle(9)).toBe(4.0)
    expect(limitForBortle(42)).toBe(4.0)
  })

  it('removes artificial light before electric lighting', () => {
    expect(artificialLightFactor(1492)).toBe(0)
    expect(artificialLightFactor(1935)).toBeCloseTo(0.5)
    expect(artificialLightFactor(2026)).toBe(1)
    expect(nightLimit(9, -43)).toBe(7.6)
    expect(nightLimit(9, 2026)).toBe(4.0)
  })

  it('scales the Bortle class back for past years, like the limiting magnitude', () => {
    expect(bortleInYear(9, 2026)).toBe(9)
    expect(bortleInYear(9, 1935)).toBe(5)
    expect(bortleInYear(9, 1492)).toBe(1)
    expect(limitForBortle(bortleInYear(7, 1935))).toBeCloseTo(nightLimit(7, 1935))
  })
})
