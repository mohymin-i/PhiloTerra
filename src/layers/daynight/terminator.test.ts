import { describe, expect, it } from 'vitest'
import { nightPolygon, terminatorLine } from './terminator'

describe('night polygon', () => {
  it('puts the terminator 90° from the Sun on the equator', () => {
    const ring = nightPolygon(10, 0).geometry.coordinates[0]
    // At lon ±90 the terminator crosses the equator.
    const at = (lon: number) => ring.find(([l]) => l === lon)![1]
    expect(at(90)).toBeCloseTo(0, 6)
    expect(at(-90)).toBeCloseTo(0, 6)
    // Opposite the Sun the night reaches up to 80°N (polar day in the north).
    expect(at(180)).toBeCloseTo(80, 6)
    expect(at(0)).toBeCloseTo(-80, 6)
  })

  it('closes towards the dark pole', () => {
    const north = nightPolygon(-23, 30).geometry.coordinates[0]
    expect(north.at(-2)![1]).toBe(90)
    const south = nightPolygon(23, 30).geometry.coordinates[0]
    expect(south.at(-2)![1]).toBe(-90)
    expect(south.at(-1)).toEqual(south[0])
  })

  it('draws the line along the terminator only, not where the polygon closes', () => {
    const line = terminatorLine(23, 30).geometry.coordinates
    const ring = nightPolygon(23, 30).geometry.coordinates[0]
    expect(line).toEqual(ring.slice(0, line.length))
    expect(line.map(([lon]) => lon)).toEqual([...new Set(line.map(([lon]) => lon))])
    expect(line.every(([, lat]) => Math.abs(lat) < 90)).toBe(true)
  })
})
