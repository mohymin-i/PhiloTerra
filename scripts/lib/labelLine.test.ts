import { describe, expect, it } from 'vitest'
import type { Position } from 'geojson'
import { labelGeometry } from './labelLine.ts'

/** A ring round a box, counter-clockwise. */
const box = (w: number, s: number, e: number, n: number): Position[] => [
  [w, s],
  [e, s],
  [e, n],
  [w, n],
  [w, s],
]

describe('where an area is named', () => {
  it('writes a long, narrow area along its length, west to east', () => {
    const g = labelGeometry([box(10, 0, 30, 3)])
    expect(g.type).toBe('LineString')
    const line = g.coordinates as Position[]
    expect(line[0][0]).toBeLessThan(line[line.length - 1][0])
    // Straight down the middle, inside the area.
    for (const [lon, lat] of line) {
      expect(lon).toBeGreaterThan(10)
      expect(lon).toBeLessThan(30)
      expect(lat).toBeCloseTo(1.5, 0)
    }
  })

  it('follows a range running north to south', () => {
    const g = labelGeometry([box(0, -20, 3, 10)])
    expect(g.type).toBe('LineString')
    const line = g.coordinates as Position[]
    const lats = line.map((p) => p[1])
    expect(Math.max(...lats) - Math.min(...lats)).toBeGreaterThan(20)
  })

  it('bends along an arc', () => {
    // A chevron: the middle of the name sits higher than its ends.
    const arc: Position[] = [
      [0, 0],
      [10, 6],
      [20, 0],
      [20, 2],
      [10, 8],
      [0, 2],
      [0, 0],
    ]
    const g = labelGeometry([arc])
    expect(g.type).toBe('LineString')
    const line = g.coordinates as Position[]
    const middle = line[Math.floor(line.length / 2)][1]
    expect(middle).toBeGreaterThan(line[0][1] + 2)
  })

  it('names a compact area at one point inside it', () => {
    const g = labelGeometry([box(10, 10, 14, 13)])
    expect(g.type).toBe('Point')
    const [lon, lat] = g.coordinates as Position
    expect(lon).toBeGreaterThan(10)
    expect(lon).toBeLessThan(14)
    expect(lat).toBeGreaterThan(10)
    expect(lat).toBeLessThan(13)
  })

  it('uses a point near the poles', () => {
    expect(labelGeometry([box(-60, -80, 60, -75)]).type).toBe('Point')
  })
})
