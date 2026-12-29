import { describe, expect, it } from 'vitest'
import { Body, Equator, Horizon } from 'astronomy-engine'
import { astroTimeForYear, observer } from './astro'
import {
  eqjToHor,
  horizontal,
  limitingMagnitude,
  project,
  screenDirection,
  unproject,
} from './project'
import { FAINTEST_STAR, starVector } from './catalog'
import { limitForBortle } from './skyglow'
import { data, fs } from '../worlds/testData'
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

  it('points along the great circle, as the lit side of the Moon does', () => {
    type Point = { alt: number; az: number }
    const vector = ({ alt, az }: Point) => {
      const [a, z] = [(alt * Math.PI) / 180, (az * Math.PI) / 180]
      return [Math.cos(a) * Math.cos(z), Math.cos(a) * Math.sin(z), Math.sin(a)]
    }
    /** A thousandth of the way along the straight line in space from one to the other, seen from here. */
    const step = (from: Point, to: Point): Point => {
      const [f, t] = [vector(from), vector(to)]
      const [x, y, z] = f.map((v, i) => v + (t[i] - v) / 1000)
      return {
        alt: (Math.atan2(z, Math.hypot(x, y)) * 180) / Math.PI,
        az: (Math.atan2(y, x) * 180) / Math.PI,
      }
    }
    const turn = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))
    let furthest = 0
    for (let i = 0; i < 200; i++) {
      const view = { cx: 200, cy: 180, radius: 170, zoom: 1.5, rotation: (i * 31) % 360 }
      const moon = { alt: 2 + ((i * 7) % 85), az: (i * 53) % 360 }
      const sun = { alt: -60 + ((i * 11) % 70), az: (i * 113) % 360 }
      const p = project(view, moon.alt, moon.az)
      const near = step(moon, sun)
      const q = project(view, near.alt, near.az)
      const direction = screenDirection(view, moon, sun)
      expect(turn(direction, Math.atan2(q.y - p.y, q.x - p.x))).toBeLessThan(0.01)
      const far = project(view, sun.alt, sun.az)
      furthest = Math.max(furthest, turn(direction, Math.atan2(far.y - p.y, far.x - p.x)))
    }
    // The straight line to where the Sun is on screen can point almost the other way.
    expect(furthest).toBeGreaterThan(2)
  })

  it('knows how faint its stars go, short of the darkest skies', () => {
    const stars = JSON.parse(
      new TextDecoder().decode(fs.readFileSync(data('sky/stars.json'))),
    ) as number[][]
    expect(Math.max(...stars.map((s) => s[2]))).toBe(FAINTEST_STAR)
    // What the planetarium's note says: the limits of Bortle 1 to 3 are fainter, 4's isn't.
    expect([1, 2, 3, 4].map((b) => limitForBortle(b) > FAINTEST_STAR)).toEqual([
      true,
      true,
      true,
      false,
    ])
  })

  it('dims the sky with twilight', () => {
    expect(limitingMagnitude(-30)).toBe(6.5)
    expect(limitingMagnitude(-9)).toBeCloseTo(2.75)
    expect(limitingMagnitude(5)).toBe(-2)
  })
})
