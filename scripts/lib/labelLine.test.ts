import { describe, expect, it } from 'vitest'
import type { Position } from 'geojson'
import { inPart } from '../../src/lib/polygons.ts'
import { labelGeometry } from './labelLine.ts'

/** A ring round a box, counter-clockwise. */
const box = (w: number, s: number, e: number, n: number): Position[] => [
  [w, s],
  [e, s],
  [e, n],
  [w, n],
  [w, s],
]

/** A band of half-width `w` along a path, as a closed ring. */
function band(path: Position[], w: number): Position[] {
  const side = (sign: number) =>
    path.map(([x, y], i) => {
      const [ax, ay] = path[Math.max(0, i - 1)]
      const [bx, by] = path[Math.min(path.length - 1, i + 1)]
      const len = Math.hypot(bx - ax, by - ay)
      return [x - (sign * w * (by - ay)) / len, y + (sign * w * (bx - ax)) / len]
    })
  const left = side(1)
  return [...left, ...side(-1).reverse(), left[0]]
}

/** Every vertex of a line label lies inside the area. */
function expectInside(rings: Position[][]) {
  const g = labelGeometry(rings)
  const points = g.type === 'Point' ? [g.coordinates as Position] : (g.coordinates as Position[])
  for (const [lon, lat] of points) expect(inPart(lon, lat, rings), `${lon}, ${lat}`).toBe(true)
  return g
}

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

  it('follows a range that bends twice, as the Andes do, without leaving it', () => {
    // An S: a parabola can't follow it, so the curve must run down its middle.
    const path = Array.from({ length: 61 }, (_, i): Position => {
      const lat = -40 + i
      return [-70 + 3 * Math.sin((i / 60) * 2 * Math.PI), lat]
    })
    const g = expectInside([band(path, 0.8)])
    expect(g.type).toBe('LineString')
  })

  it('names an L-shaped plain at a point inside it, not along a line across the corner', () => {
    const ring: Position[] = [
      [0, 0],
      [30, 0],
      [30, 3],
      [3, 3],
      [3, 20],
      [0, 20],
      [0, 0],
    ]
    expectInside([ring])
  })

  it("doesn't run the name across a hole (a lake in a plain)", () => {
    const outer = box(0, 15, 40, 18)
    const lake = box(15, 15.5, 25, 17.5)
    expectInside([outer, lake])
  })

  it('keeps any line it draws inside the area, for arcs bent ever further', () => {
    for (const deg of [30, 90, 150, 200, 270, 330]) {
      const path = Array.from({ length: 41 }, (_, i): Position => {
        const a = ((90 - deg / 2 + (deg * i) / 40) * Math.PI) / 180
        return [20 + 10 * Math.cos(a), 20 + 10 * Math.sin(a)]
      })
      expectInside([band(path, 1.5)])
    }
  })
})
