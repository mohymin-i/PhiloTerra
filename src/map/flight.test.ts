import { describe, expect, it } from 'vitest'
import { MAX_FLIGHT_MS, flightMs, naturalFlightMs } from './flight'

const PARIS = { lat: 48.8566, lon: 2.3522, zoom: 11 }
const TOKYO = { lat: 35.6812, lon: 139.7671, zoom: 11 }
const WORLD = { lat: 20, lon: 0, zoom: 1.5 }

describe('naturalFlightMs', () => {
  it('matches MapLibre flights timed in the app (1280 px wide)', () => {
    // Timed: world view → Paris 4.2 s, Paris → Tokyo 7.5 s.
    expect(naturalFlightMs(WORLD, PARIS, 1280) / 1000).toBeCloseTo(4.2, 0)
    expect(naturalFlightMs(PARIS, TOKYO, 1280) / 1000).toBeCloseTo(7.5, 0)
  })

  it('is zero for no move, and short for a zoom alone', () => {
    expect(naturalFlightMs(PARIS, PARIS, 1280)).toBe(0)
    expect(naturalFlightMs(PARIS, { ...PARIS, zoom: 12 }, 1280)).toBeLessThan(700)
  })

  it('flies the short way across the antimeridian', () => {
    const fiji = { lat: -17.7, lon: 178, zoom: 8 }
    const samoa = { lat: -13.8, lon: -172, zoom: 8 }
    const across = naturalFlightMs(fiji, samoa, 1280)
    const roundTheWorld = naturalFlightMs(fiji, { ...samoa, lon: 188 - 360 * 2 }, 1280)
    expect(across).toBeLessThan(3000)
    expect(roundTheWorld).toBeCloseTo(across, 6)
  })
})

describe('flightMs', () => {
  it('keeps short hops at their natural pace and caps long ones', () => {
    const nearby = { lat: 48.87, lon: 2.33, zoom: 11 }
    expect(flightMs(PARIS, nearby, 1280)).toBe(naturalFlightMs(PARIS, nearby, 1280))
    expect(flightMs(PARIS, TOKYO, 1280)).toBe(MAX_FLIGHT_MS)
  })
})
