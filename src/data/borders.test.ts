import { describe, expect, it } from 'vitest'
import { colorIndex } from './borderSnapshots'
import { borderAt, decodeBorders, snapshotFor, snapshotYear, type Borders } from './borders'
import { threeSquares } from './topojson.fixture'

describe('historical borders', () => {
  it('picks the latest snapshot at or before a year', () => {
    expect(snapshotFor(1492)).toBe('1492')
    expect(snapshotFor(1499.5)).toBe('1492')
    expect(snapshotFor(-43)).toBe('bc100')
    expect(snapshotFor(0)).toBe('bc1')
    expect(snapshotFor(2026)).toBe('2010')
    expect(snapshotFor(-200_000)).toBeNull()
    expect(snapshotYear('bc323')).toBe(-322)
  })

  it('finds the polygon containing a point, respecting holes', () => {
    const borders: Borders = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: { NAME: 'Donut' },
          geometry: {
            type: 'Polygon',
            coordinates: [
              [[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]],
              [[4, 4], [6, 4], [6, 6], [4, 6], [4, 4]],
            ],
          },
        },
        {
          type: 'Feature',
          properties: { NAME: 'Islands' },
          geometry: {
            type: 'MultiPolygon',
            coordinates: [
              [[[20, 0], [22, 0], [22, 2], [20, 2], [20, 0]]],
              [[[30, 0], [32, 0], [32, 2], [30, 2], [30, 0]]],
            ],
          },
        },
      ],
    } // prettier-ignore
    expect(borderAt(borders, 1, 1)?.properties.NAME).toBe('Donut')
    expect(borderAt(borders, 5, 5)).toBeNull()
    expect(borderAt(borders, 1, 31)?.properties.NAME).toBe('Islands')
    expect(borderAt(borders, 50, 50)).toBeNull()
  })

  it('assigns stable usual colours', () => {
    expect(colorIndex('Roman Empire')).toBe(colorIndex('Roman Empire'))
    expect(colorIndex('Venice')).toBeLessThan(8)
  })

  it('decodes a snapshot: the mosaic, and borders between different polities once', () => {
    const { areas, lines } = decodeBorders(threeSquares)
    expect(borderAt(areas, 0.5, 0.5)?.properties.NAME).toBe('A')
    expect(borderAt(areas, 0.5, 2.5)?.properties.NAME).toBeNull() // unclaimed land
    // A|B and B|unclaimed; the coasts (outer edges) are left to the base map.
    expect(lines.geometry.coordinates).toEqual([
      [[1, 0], [1, 1]],
      [[2, 0], [2, 1]],
    ]) // prettier-ignore
  })
})
