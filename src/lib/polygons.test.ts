import { describe, expect, it } from 'vitest'
import type { Position } from 'geojson'
import { boxesAround, clipPart, labelPoint, outlineLines, partArea } from './polygons'

const square = (x: number, y: number, size: number): Position[] => [
  [x, y],
  [x + size, y],
  [x + size, y + size],
  [x, y + size],
  [x, y],
]

describe('polygon helpers', () => {
  it('ranks parts by area, shrinking longitudes away from the equator', () => {
    expect(partArea([square(0, 0, 2)])).toBeCloseTo(4, 2)
    expect(partArea([square(0, 59, 2)])).toBeCloseTo(4 * Math.cos(60 * (Math.PI / 180)), 2)
  })

  it('puts a label inside a crescent, where the centroid would fall outside', () => {
    // A C shape: the centre of its bounding box (5, 5) is in the empty middle.
    const c: Position[] = [[0, 0], [10, 0], [10, 2], [2, 2], [2, 8], [10, 8], [10, 10], [0, 10], [0, 0]] // prettier-ignore
    const [x, y] = labelPoint([c])
    expect(x).toBeLessThan(2)
    expect(y).toBeGreaterThan(0)
    expect(y).toBeLessThan(10)
  })

  it('puts a square’s label near its middle, and avoids holes', () => {
    const [x, y] = labelPoint([square(0, 0, 10)])
    expect(x).toBeCloseTo(5, 0)
    expect(y).toBeCloseTo(5, 0)
    const [hx] = labelPoint([square(0, 0, 10), square(3, 3, 4)])
    expect(hx < 3 || hx > 7).toBe(true)
  })

  it('drops the seams where data splits a polygon at ±180°', () => {
    const east: Position[] = [[170, 60], [180, 60], [180, 70], [170, 70], [170, 60]] // prettier-ignore
    const lines = outlineLines({ type: 'Polygon', coordinates: [east] })
    const segments = lines.flatMap((l) => l.slice(1).map((p, i) => [l[i], p]))
    expect(segments).toHaveLength(3)
    expect(segments.some(([a, b]) => a[0] === 180 && b[0] === 180)).toBe(false)
  })

  it('clips a part to a box, or gives null if it is outside', () => {
    const clipped = clipPart([square(0, 0, 10)], [5, 5, 20, 20])!
    expect(partArea(clipped)).toBeCloseTo(25, 0)
    expect(clipPart([square(0, 0, 10)], [30, 30, 40, 40])).toBeNull()
  })

  it('splits a view box at the antimeridian', () => {
    expect(
      boxesAround([
        [10, 40],
        [20, 50],
      ]),
    ).toEqual([[10, 40, 20, 50]])
    expect(boxesAround([[170, 50], [-170, 60]])).toEqual([[170, 50, 180, 60], [-180, 50, -170, 60]]) // prettier-ignore
    expect(
      boxesAround([
        [-120, 0],
        [100, 10],
        [0, 5],
      ]),
    ).toBeNull()
  })
})
