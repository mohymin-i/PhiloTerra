import { describe, expect, it } from 'vitest'
import {
  bboxAround,
  bboxFromBounds,
  compass,
  coordKey,
  distanceKm,
  formatLatitude,
  formatLongitude,
  latitudeBelt,
  tileKeysForBBox,
  wrapLongitude,
} from './geo'

describe('geo', () => {
  it('wraps longitudes, leaving in-range values exactly as they are', () => {
    expect(wrapLongitude(12.49223)).toBe(12.49223)
    expect(wrapLongitude(180)).toBe(180)
    expect(wrapLongitude(-180)).toBe(-180)
    expect(wrapLongitude(190)).toBe(-170)
    expect(wrapLongitude(-190)).toBe(170)
  })

  it('formats coordinates and request keys', () => {
    expect(formatLatitude(-33.8688, 1)).toBe('33.9° S')
    expect(formatLongitude(151.2093, 0)).toBe('151° E')
    expect(coordKey({ lat: 41.8955, lon: 12.4733 }, 2)).toBe('41.90,12.47')
  })

  it('names the belt a latitude lies in', () => {
    const belts = [0, -15, 20, 23, -25, 45, 60, -70, 85].map(latitudeBelt)
    expect(belts).toEqual([
      ...Array(4).fill('in the tropics'),
      'in the subtropics',
      'at mid-latitudes',
      'at high latitudes',
      'at high latitudes',
      'near the pole',
    ])
  })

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

  it('wraps map bounds that run past ±180°, covering tiles on both sides', () => {
    // A view over Fiji: the map reports east as 185°.
    const b = bboxFromBounds(-20, 175, -15, 185)
    expect(b).toEqual({ south: -20, north: -15, west: 175, east: -175 })
    const keys = tileKeysForBBox(b, 5)
    expect(keys).toContain('-4_35')
    expect(keys).toContain('-4_-36')
    // Reported west of −180° too.
    expect(bboxFromBounds(0, -188, 5, -170).west).toBe(172)
    expect(bboxFromBounds(80, -200, 90, 200)).toEqual({
      south: 80,
      north: 90,
      west: -180,
      east: 180,
    })
  })

  it('lists the tiles covering a bbox', () => {
    expect(tileKeysForBBox({ south: 41, north: 42, west: 12, east: 13 }, 5)).toEqual(['8_2'])
    expect(tileKeysForBBox({ south: 44, north: 46, west: 9, east: 11 }, 5).sort()).toEqual(
      ['8_1', '8_2', '9_1', '9_2'].sort(),
    )
  })

  it('names compass directions', () => {
    expect(compass(0)).toBe('N')
    expect(compass(93)).toBe('E')
    expect(compass(225)).toBe('SW')
    expect(compass(359)).toBe('N')
  })
})
