import { describe, expect, it } from 'vitest'
import { AstroTime } from 'astronomy-engine'
import {
  astroTimeForYear,
  compass,
  formatSolarTime,
  localMidnight,
  moonInfo,
  nextLocalSolarEclipse,
  nextLunarEclipse,
  phaseName,
  subsolarPoint,
  sunEvents,
} from './astro'
import { dateToYear } from '../time/time'

const at = (iso: string) => astroTimeForYear(dateToYear(new Date(iso)))!

describe('sky calculations', () => {
  it('converts years to astronomy time', () => {
    expect(at('2000-01-01T12:00:00Z').ut).toBeCloseTo(0, 6)
    expect(astroTimeForYear(1950 - 66e6)).toBeNull()
  })

  it('finds local solar midnight', () => {
    // Longitude 90°E is 6 h ahead of UT in solar time.
    const t = at('2024-06-01T03:00:00Z')
    const m = localMidnight(t, 90)
    expect(formatSolarTime(m, 90)).toBe('00:00')
    expect(m.ut).toBeLessThanOrEqual(t.ut)
    expect(t.ut - m.ut).toBeLessThan(1)
  })

  it('computes sunrise and sunset in solar time', () => {
    // At the equinox the Sun rises ~06:00 and sets ~18:00 solar time anywhere
    // (a few minutes off for refraction and the equation of time).
    const e = sunEvents({ lat: 0, lon: 0 }, at('2024-03-20T12:00:00Z'))
    const toMin = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3))
    expect(Math.abs(toMin(formatSolarTime(e.sunrise, 0)) - 360)).toBeLessThan(15)
    expect(Math.abs(toMin(formatSolarTime(e.sunset, 0)) - 1080)).toBeLessThan(15)
    expect(e.polar).toBeNull()
  })

  it('detects polar night', () => {
    const e = sunEvents({ lat: 80, lon: 0 }, at('2024-12-21T12:00:00Z'))
    expect(e.polar).toBe('night')
  })

  it('finds the 8 April 2024 total solar eclipse from Dallas', () => {
    const e = nextLocalSolarEclipse({ lat: 32.78, lon: -96.8 }, at('2024-03-01T00:00:00Z'))
    expect(e.kind).toBe('total')
    expect(e.visible).toBe(true)
    expect(e.peak.date.toISOString().slice(0, 13)).toBe('2024-04-08T18')
  })

  it('finds the 14 March 2025 total lunar eclipse', () => {
    const e = nextLunarEclipse({ lat: 40.7, lon: -74 }, at('2025-01-01T00:00:00Z'))
    expect(e.kind).toBe('total')
    expect(e.peak.date.toISOString().slice(0, 10)).toBe('2025-03-14')
    expect(e.visible).toBe(true)
  })

  it('describes moon phases', () => {
    expect(phaseName(0)).toBe('New moon')
    expect(phaseName(178)).toBe('Full moon')
    expect(phaseName(92)).toBe('First quarter')
    // 2024-04-08 was a new moon (the eclipse).
    const m = moonInfo({ lat: 0, lon: 0 }, at('2024-04-08T18:00:00Z'))
    expect(m.illuminated).toBeLessThan(0.01)
  })

  it('places the subsolar point', () => {
    // June solstice ~noon UT: Sun over the Tropic of Cancer near Greenwich.
    const p = subsolarPoint(new AstroTime(new Date('2024-06-20T12:00:00Z')))
    expect(p.lat).toBeCloseTo(23.44, 0)
    expect(Math.abs(p.lon)).toBeLessThan(3)
  })

  it('names compass directions', () => {
    expect(compass(0)).toBe('N')
    expect(compass(93)).toBe('E')
    expect(compass(225)).toBe('SW')
    expect(compass(359)).toBe('N')
  })
})
