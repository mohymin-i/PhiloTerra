import { describe, expect, it } from 'vitest'
import { seaLevelAt, volcanoesNear, type Volcano } from './earth'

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
  })
  it('keeps those within range, nearest first', () => {
    const all = [v('Etna', 37.75, 14.99), v('Vesuvius', 40.82, 14.43), v('Hekla', 63.98, -19.7)]
    const near = volcanoesNear(all, 40.85, 14.27, 400)
    expect(near.map((x) => x.name)).toEqual(['Vesuvius', 'Etna'])
    expect(near[0].distanceKm).toBeLessThan(20)
  })
})
