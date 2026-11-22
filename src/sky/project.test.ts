import { describe, expect, it } from 'vitest'
import { Body, Equator, Horizon } from 'astronomy-engine'
import { astroTimeForYear, observer } from './astro'
import { eqjToHor, horizontal, limitingMagnitude, project, unproject } from './project'
import { starVector } from './catalog'
import { dateToYear } from '../time/time'

describe('sky projection', () => {
  const place = { lat: 41.9, lon: 12.5 }
  const t = astroTimeForYear(dateToYear(new Date('2024-08-12T21:00:00Z')))!

  it('matches astronomy-engine horizontal coordinates', () => {
    for (const body of [Body.Jupiter, Body.Saturn, Body.Moon]) {
      const obs = observer(place)
      const j2000 = Equator(body, t, obs, false, true)
      const r = (j2000.ra * 15 * Math.PI) / 180
      const d = (j2000.dec * Math.PI) / 180
      const v: [number, number, number] = [
        Math.cos(d) * Math.cos(r),
        Math.cos(d) * Math.sin(r),
        Math.sin(d),
      ]
      const mine = horizontal(eqjToHor(place, t), v)
      const ofDate = Equator(body, t, obs, true, true)
      const ref = Horizon(t, obs, ofDate.ra, ofDate.dec)
      expect(mine.alt).toBeCloseTo(ref.altitude, 1)
      expect(Math.abs(((mine.az - ref.azimuth + 540) % 360) - 180)).toBeLessThan(0.1)
    }
  })

  it('applies proper motion', () => {
    // Barnard's Star-like motion: 10"/yr in dec moves ~2.8° in 1000 years.
    const s = { ra: 0, dec: 0, mag: 9, ci: 1, pmra: 0, pmdec: 10_000, name: '' }
    const [, , z] = starVector(s, 1000)
    expect((Math.asin(z) * 180) / Math.PI).toBeCloseTo(2.78, 1)
  })

  it('round-trips the dome projection', () => {
    const view = { cx: 200, cy: 200, radius: 180, zoom: 1.3, rotation: 40 }
    for (const [alt, az] of [
      [10, 0],
      [45, 135],
      [80, 300],
    ]) {
      const p = project(view, alt, az)
      const back = unproject(view, p.x, p.y)
      expect(back.alt).toBeCloseTo(alt, 6)
      expect(back.az).toBeCloseTo(az, 6)
    }
    // Horizon sits on the radius at zoom 1; east is left when north is up.
    const east = project({ ...view, zoom: 1, rotation: 0 }, 0, 90)
    expect(east.x).toBeCloseTo(20)
    expect(east.y).toBeCloseTo(200)
  })

  it('dims the sky with twilight', () => {
    expect(limitingMagnitude(-30)).toBe(6.5)
    expect(limitingMagnitude(-9)).toBeCloseTo(2.75)
    expect(limitingMagnitude(5)).toBe(-2)
  })
})
