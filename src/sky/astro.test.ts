import { describe, expect, it } from 'vitest'
import { AstroTime, SearchLocalSolarEclipse } from 'astronomy-engine'
import {
  astroTimeForYear,
  formatSolarTime,
  localMidnight,
  moonInfo,
  nextLocalSolarEclipse,
  nextLunarEclipse,
  observer,
  phaseName,
  subsolarPoint,
  sunAltitude,
  sunCovered,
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
    expect(e.at).toBeNull()
    expect(e.best.date.toISOString().slice(0, 13)).toBe('2024-04-08T18')
  })

  it('gives what can be seen of a solar eclipse whose peak is below the horizon', () => {
    // 12 August 2026: total over Spain just before sunset. In Rome the Sun sets first; at the
    // peak, below the horizon, 95% of it would be covered.
    const rome = { lat: 41.9, lon: 12.5 }
    const e = nextLocalSolarEclipse(rome, at('2026-07-01T00:00:00Z'))
    expect(e.at).toBe('sunset')
    expect(e.kind).toBe('partial')
    expect(sunAltitude(rome, e.best)).toBeCloseTo(0, 2)
    expect(e.obscuration).toBeGreaterThan(0.7)
    expect(e.obscuration).toBeLessThan(0.76)
    expect(
      nextLocalSolarEclipse({ lat: 39.57, lon: 2.65 }, at('2026-07-01T00:00:00Z')),
    ).toMatchObject({
      kind: 'total', // Palma, with the Sun still just up
      at: null,
    })
  })

  it('never gives a solar eclipse with the Sun down, or one that covers nothing', () => {
    const found = { null: 0, sunrise: 0, sunset: 0 }
    for (let i = 0; i < 120; i++) {
      // Spread evenly over the globe, and over a century.
      const place = {
        lat: (Math.asin(1 - (2 * (i + 0.5)) / 120) * 180) / Math.PI,
        lon: ((i * 137.508) % 360) - 180,
      }
      const e = nextLocalSolarEclipse(place, astroTimeForYear(1980 + ((i * 7) % 100))!)
      expect(sunAltitude(place, e.best)).toBeGreaterThan(-0.01)
      expect(e.obscuration).toBeGreaterThanOrEqual(0.005)
      found[`${e.at}`]++
    }
    expect(found.sunrise).toBeGreaterThan(0)
    expect(found.sunset).toBeGreaterThan(0)
    expect(found.null).toBeGreaterThan(80)
  })

  it('works out how much of the Sun is covered as astronomy-engine does at a peak', () => {
    for (let i = 0; i < 40; i++) {
      const place = { lat: -80 + i * 4, lon: ((i * 97) % 360) - 180 }
      const e = SearchLocalSolarEclipse(at('2030-01-01T00:00:00Z'), observer(place))
      const mine = sunCovered(place, e.peak.time)
      expect(mine.kind).toBe(e.kind)
      expect(Math.abs(mine.obscuration - e.obscuration)).toBeLessThan(0.003)
    }
    expect(sunCovered({ lat: 0, lon: 0 }, at('2030-01-20T12:00:00Z'))).toEqual({
      obscuration: 0,
      kind: null,
    })
  })

  it('finds the 14 March 2025 total lunar eclipse', () => {
    const e = nextLunarEclipse({ lat: 40.7, lon: -74 }, at('2025-01-01T00:00:00Z'))
    expect(e.kind).toBe('total')
    expect(e.peak.date.toISOString().slice(0, 10)).toBe('2025-03-14')
    expect(e.visible).toBe('peak')
  })

  it('says when only part of a lunar eclipse can be seen', () => {
    // 14 March 2025, total at 06:59 UTC: the Moon had set in Rome, eclipsed, and was up nowhere
    // near India.
    const from = (lat: number, lon: number) =>
      nextLunarEclipse({ lat, lon }, at('2025-01-01T00:00:00Z')).visible
    expect(from(41.9, 12.5)).toBe('part')
    expect(from(28.6, 77.2)).toBe('no')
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
})
