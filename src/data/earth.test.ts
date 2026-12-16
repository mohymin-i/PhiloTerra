import { describe, expect, it } from 'vitest'
import { eruptionState, recentlyActive, seaLevelAt, volcanoesNear, type Volcano } from './earth'

describe('sea level timeline', () => {
  it('follows the post-glacial rise and projections', () => {
    expect(seaLevelAt(1950 - 20_000)).toBe(-125)
    expect(seaLevelAt(2020)).toBe(0)
    expect(seaLevelAt(2100)).toBeCloseTo(0.51)
    expect(seaLevelAt(2075)).toBeCloseTo(0.33)
    expect(seaLevelAt(-43)).toBeCloseTo(-0.2, 1)
    expect(seaLevelAt(1950 - 30_000)).toBeNull()
    expect(seaLevelAt(2200)).toBeNull()
  })
})

describe('volcanoes near a place', () => {
  const v = (name: string, lat: number, lon: number): Volcano => ({
    id: 1,
    name,
    type: 'Stratovolcano',
    lastEruption: 1944,
    country: 'Italy',
    lat,
    lon,
    summary: '',
    eruptions: [],
  })
  it('keeps those within range, nearest first', () => {
    const all = [v('Etna', 37.75, 14.99), v('Vesuvius', 40.82, 14.43), v('Hekla', 63.98, -19.7)]
    const near = volcanoesNear(all, 40.85, 14.27, 400)
    expect(near.map((x) => x.name)).toEqual(['Vesuvius', 'Etna'])
    expect(near[0].distanceKm).toBeLessThan(20)
  })
})

describe('a volcano at a moment', () => {
  // Vesuvius, as the GVP dates some of its eruptions.
  const vesuvius: Volcano = {
    id: 211020,
    name: 'Vesuvius',
    type: 'Stratovolcano',
    lastEruption: 1944,
    country: 'Italy',
    lat: 40.821,
    lon: 14.426,
    summary: null,
    eruptions: [
      { start: -2419, end: -2419, approximate: true },
      { start: 79, end: 79, approximate: false },
      { start: 1631, end: 1631, approximate: false },
      { start: 1875, end: 1906, approximate: false },
      { start: 1913, end: 1944, approximate: false },
    ],
  }

  it('is erupting through the years an eruption ran, and otherwise had its last before', () => {
    expect(eruptionState(vesuvius, 79.6)).toEqual({ erupting: vesuvius.eruptions[1] })
    expect(eruptionState(vesuvius, 1930)).toEqual({ erupting: vesuvius.eruptions[4] })
    expect(eruptionState(vesuvius, 1700)).toEqual({ last: vesuvius.eruptions[2] })
    expect(eruptionState(vesuvius, -3000)).toBeNull()
  })

  it('counts as recently active for a century after an eruption ends', () => {
    expect(recentlyActive(vesuvius, 79)).toBe(true)
    expect(recentlyActive(vesuvius, 179)).toBe(true)
    expect(recentlyActive(vesuvius, 180)).toBe(false)
    expect(recentlyActive(vesuvius, 2040)).toBe(true)
    expect(recentlyActive(vesuvius, 2045)).toBe(false)
  })
})
