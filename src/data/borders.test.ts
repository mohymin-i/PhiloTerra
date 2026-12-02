import { describe, expect, it } from 'vitest'
import { BORDER_FILES, BORDER_PERIODS } from './borderPeriods'
import { colorIndex } from './bordersShared'
import {
  borderAt,
  borderFile,
  BORDERS_END,
  BORDERS_START,
  periodFor,
  readBorderFile,
  type Borders,
} from './borders'
import { twoSquares } from './topojson.fixture'

describe('historical borders', () => {
  it('finds the period of unchanged borders a year falls in', () => {
    expect(BORDERS_START).toBe(-3399) // 3400 BCE
    expect(periodFor(BORDERS_START - 1)).toBeNull()
    expect(periodFor(BORDERS_END)).toBeNull() // the base map's borders from here
    expect(periodFor(BORDERS_START)).toBe(BORDERS_START)
    for (const year of [-753.5, 0, 500, 1492.8, BORDERS_END - 0.01]) {
      const period = periodFor(year)!
      const next = BORDER_PERIODS[BORDER_PERIODS.indexOf(period) + 1] ?? BORDERS_END
      expect(period).toBeLessThanOrEqual(year)
      expect(next).toBeGreaterThan(year)
    }
  })

  it('names the file holding each period', () => {
    expect(borderFile(BORDERS_START)).toBe('bc3400')
    expect(BORDER_FILES[0]).toBe(BORDERS_START)
    const last = BORDER_PERIODS.at(-1)!
    expect(borderFile(last)).toBe(String(BORDER_FILES.at(-1)))
    expect(BORDER_FILES.every((f) => BORDER_PERIODS.includes(f))).toBe(true)
  })

  it('finds the polygon containing a point, respecting holes', () => {
    const props = (NAME: string) => ({ NAME, WIKI: null, SPAN: [0, 1] as [number, number], FROM: 0, UNTIL: 1, COLOR: 0, LABEL_X: 0, LABEL_Y: 0, AREA: 1 }) // prettier-ignore
    const borders: Borders = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: props('Donut'),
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
          properties: props('Islands'),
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

  it('reads each period of a file: its polities, and the borders between them once', () => {
    const read = readBorderFile(twoSquares)
    const early = read(5)
    expect(early.areas.features.map((f) => f.properties.NAME)).toEqual(['A', 'B'])
    expect(borderAt(early.areas, 0.5, 0.5)?.properties.NAME).toBe('A')
    expect(borderAt(early.areas, 0.5, 1.5)?.properties.PARTOF).toEqual([{ name: 'A', wiki: 'A' }])
    // The A|B border, each end where it meets the coast; the coasts are left to the base map.
    const [border] = early.lines.geometry.coordinates
    expect([border[0], border.at(-1)]).toEqual([[1, 0], [1, 1]]) // prettier-ignore
    const late = read(10)
    expect(late.areas.features.map((f) => f.properties.NAME)).toEqual(['AB'])
    expect(late.lines.geometry.coordinates).toEqual([])
    expect(read(5)).toBe(early) // worked out once
  })

  it('smooths borders and areas alike, so they stay in step', () => {
    const { areas, lines } = readBorderFile(twoSquares)(0)
    const outline = areas.features[0].geometry.coordinates.flat(2).map(String)
    for (const point of lines.geometry.coordinates[0]) expect(outline).toContain(String(point))
  })
})
