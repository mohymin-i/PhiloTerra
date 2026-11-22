import { describe, expect, it } from 'vitest'
import { bboxAround, distanceKm, formatDistance, tileKeysForBBox } from './geo'

describe('geo', () => {
  it('computes great-circle distance', () => {
    // Rome to Paris is about 1,106 km.
    expect(distanceKm(41.9028, 12.4964, 48.8566, 2.3522)).toBeCloseTo(1106, -1)
    expect(distanceKm(10, 10, 10, 10)).toBe(0)
  })

  it('builds a bbox of the right size', () => {
    const b = bboxAround(0, 0, 111.32)
    expect(b.north).toBeCloseTo(1)
    expect(b.south).toBeCloseTo(-1)
    expect(b.east).toBeCloseTo(1)
  })

  it('wraps a bbox across the antimeridian', () => {
    const b = bboxAround(0, 179.9, 50)
    expect(b.west).toBeGreaterThan(b.east)
    const keys = tileKeysForBBox(b, 5)
    expect(keys).toContain('-1_35')
    expect(keys).toContain('-1_-36')
  })

  it('lists the tiles covering a bbox', () => {
    expect(tileKeysForBBox({ south: 41, north: 42, west: 12, east: 13 }, 5)).toEqual(['8_2'])
    expect(tileKeysForBBox({ south: 44, north: 46, west: 9, east: 11 }, 5).sort()).toEqual(
      ['8_1', '8_2', '9_1', '9_2'].sort(),
    )
  })

  it('formats distances', () => {
    expect(formatDistance(0.25)).toBe('250 m')
    expect(formatDistance(3.456)).toBe('3.5 km')
    expect(formatDistance(42.4)).toBe('42 km')
  })
})
