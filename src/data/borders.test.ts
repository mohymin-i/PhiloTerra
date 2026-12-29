import type { Position } from 'geojson'
import { describe, expect, it } from 'vitest'
import { BORDER_FILES, BORDER_PERIODS } from './borderPeriods'
import { borderFileName, colorIndex } from './bordersShared'
import {
  borderAt,
  borderFile,
  BORDERS_END,
  BORDERS_START,
  periodFor,
  readBorderFile,
  type BorderSnapshot,
} from './borders'
import { twoSquares } from './topojson.fixture'
import { fromJulianCalendar, gregorianYear } from '../time/time'

/** Polities by name, each with the rings of its parts, and the land borders to draw. */
function snapshot(
  polities: [string, ...Position[][][]][],
  lines: Position[][] = [],
): BorderSnapshot {
  return {
    areas: {
      type: 'FeatureCollection',
      features: polities.map(([NAME, ...coordinates]) => ({
        type: 'Feature',
        properties: { NAME, WIKI: null, SPAN: [0, 1], FROM: 0, UNTIL: 1, COLOR: 0, LABEL_X: 0, LABEL_Y: 0, AREA: 1 }, // prettier-ignore
        geometry: { type: 'MultiPolygon', coordinates },
      })),
    },
    lines: {
      type: 'Feature',
      properties: {},
      geometry: { type: 'MultiLineString', coordinates: lines },
    },
  }
}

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

  it('changes on Gregorian days where the sources give Julian ones', () => {
    const old: [string, number, number, number][] = [
      ['Nice goes to Savoy', 1388, 9, 28],
      ['Savoy becomes a duchy', 1416, 2, 19],
      ['Savoy inherits Piedmont', 1418, 12, 11],
      ['Constantinople falls', 1453, 5, 29],
      ['Basel joins the Swiss', 1501, 7, 13],
      ['Portugal takes Goa', 1510, 11, 25],
      ['Tenochtitlan falls', 1521, 8, 13],
      ['Diu is ceded', 1535, 10, 25],
      ['Geneva becomes a republic', 1536, 5, 21],
      ['Portugal takes Daman', 1559, 2, 2],
      ['The peace of Cateau-Cambrésis', 1559, 4, 3],
      ['Turin is handed back', 1563, 2, 7],
      ['The English leave Tangier', 1684, 2, 6],
      ['England and Scotland unite', 1707, 5, 1],
    ]
    // Kept to five decimals of a year (startOf in scripts/lib/corrections.ts).
    const kept = (year: number) => Math.floor(year * 1e5) / 1e5
    for (const [what, year, month, day] of old) {
      expect(BORDER_PERIODS, what).toContain(kept(fromJulianCalendar(year, month, day, 0)))
      expect(BORDER_PERIODS, what).not.toContain(kept(gregorianYear(year, month, day, 0)))
    }
  })

  it('names the file holding each period', () => {
    expect(borderFile(BORDERS_START)).toBe('bc3400')
    expect(BORDER_FILES[0]).toBe(BORDERS_START)
    const last = BORDER_PERIODS.at(-1)!
    expect(borderFile(last)).toBe(borderFileName(BORDER_FILES.at(-1)!))
    expect(BORDER_FILES.every((f) => BORDER_PERIODS.includes(f))).toBe(true)
  })

  it('finds the polygon containing a point, respecting holes', () => {
    const borders = snapshot([
      ['Donut', [
        [[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]],
        [[4, 4], [6, 4], [6, 6], [4, 6], [4, 4]],
      ]],
      ['Islands', [[[20, 0], [22, 0], [22, 2], [20, 2], [20, 0]]], [[[30, 0], [32, 0], [32, 2], [30, 2], [30, 0]]]],
    ]) // prettier-ignore
    const at = (lat: number, lon: number) => borderAt(borders, lat, lon)?.properties.NAME
    expect(at(1, 1)).toBe('Donut')
    expect(at(5, 5)).toBeUndefined()
    expect(at(1, 31)).toBe('Islands')
    expect(at(50, 50)).toBeUndefined()
  })

  it('counts a point just off a coast as in its state, but not one beyond a land border', () => {
    const square: Position[][] = [[[0, 0], [2, 0], [2, 2], [0, 2], [0, 0]]] // prettier-ignore
    // Its east side is a border with unclaimed land; the others are coasts.
    const borders = snapshot([['Square', square]], [[[2, 0], [2, 2]]]) // prettier-ignore
    const at = (lat: number, lon: number) => borderAt(borders, lat, lon)?.properties.NAME
    expect(at(1, -0.1)).toBe('Square') // 11 km off the west coast
    expect(at(1, -0.2)).toBeUndefined() // 22 km off
    expect(at(1, 2.1)).toBeUndefined() // 11 km over the border
  })

  it('assigns stable usual colours', () => {
    expect(colorIndex('Roman Empire')).toBe(colorIndex('Roman Empire'))
    expect(colorIndex('Venice')).toBeLessThan(8)
  })

  it('reads each period of a file: its polities, and the borders between them once', () => {
    const read = readBorderFile(twoSquares)
    const early = read(5)
    expect(early.areas.features.map((f) => f.properties.NAME)).toEqual(['A', 'B'])
    expect(borderAt(early, 0.5, 0.5)?.properties.NAME).toBe('A')
    expect(borderAt(early, 0.5, 1.5)?.properties.PARTOF).toEqual([{ name: 'A', wiki: 'A' }])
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
