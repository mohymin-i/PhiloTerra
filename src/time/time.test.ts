import { describe, expect, it } from 'vitest'
import {
  dateToYear,
  formatYear,
  geologicScale,
  historicalScale,
  maToYear,
  parseYearInput,
  yearToDate,
  yearToMa,
} from './time'

describe('date <-> decimal year', () => {
  it('round-trips modern dates', () => {
    const d = new Date(Date.UTC(2024, 3, 8, 18, 17))
    expect(yearToDate(dateToYear(d))!.getTime()).toBeCloseTo(d.getTime(), -2)
  })

  it('maps the start of a year to an integer', () => {
    expect(dateToYear(new Date(Date.UTC(1492, 0, 1)))).toBe(1492)
  })

  it('handles BCE (astronomical year numbering)', () => {
    const d = yearToDate(-43)!
    expect(d.getUTCFullYear()).toBe(-43)
    expect(dateToYear(d)).toBe(-43)
  })

  it('returns null outside the JS Date range', () => {
    expect(yearToDate(maToYear(66))).toBeNull()
  })
})

describe('formatting and parsing', () => {
  it('formats across scales', () => {
    expect(formatYear(-43)).toBe('44 BCE')
    expect(formatYear(0)).toBe('1 BCE')
    expect(formatYear(1)).toBe('1')
    expect(formatYear(800.5)).toBe('800')
    expect(formatYear(1492)).toBe('1492-01-01')
    expect(formatYear(maToYear(66))).toBe('66 Ma')
    expect(formatYear(maToYear(2.5))).toBe('2.50 Ma')
    expect(formatYear(1950 - 50_000)).toBe('50 ka')
  })

  it('parses user input', () => {
    expect(parseYearInput('1492')).toBe(1492)
    expect(parseYearInput('44 BCE')).toBe(-43)
    expect(parseYearInput('44 bc')).toBe(-43)
    expect(parseYearInput('-43')).toBe(-43)
    expect(parseYearInput('66 Ma')).toBe(maToYear(66))
    expect(parseYearInput('20 ka')).toBe(1950 - 20_000)
    expect(Math.floor(parseYearInput('2024-04-08')!)).toBe(2024)
    expect(parseYearInput('soon')).toBeNull()
  })

  it('parses ISO dates in years 0–99 as antiquity, and rejects impossible dates', () => {
    expect(Math.floor(parseYearInput('0079-08-24')!)).toBe(79)
    expect(parseYearInput('2024-02-30')).toBeNull()
    expect(parseYearInput('2024-13-01')).toBeNull()
  })

  it('converts Ma both ways', () => {
    expect(yearToMa(maToYear(252))).toBeCloseTo(252)
  })
})

describe('slider scales', () => {
  it.each([historicalScale, geologicScale])('are monotonic and invertible', (scale) => {
    let prev = -Infinity
    for (let p = 0; p <= 1; p += 0.05) {
      const y = scale.toYear(p)
      expect(y).toBeGreaterThan(prev)
      expect(scale.toPosition(y)).toBeCloseTo(p, 6)
      prev = y
    }
  })

  it('historical scale spans 10,000 BCE to 3000 CE', () => {
    expect(historicalScale.toYear(0)).toBe(-10_000)
    expect(historicalScale.toYear(1)).toBe(3000)
  })

  it('geologic scale spans 1000 Ma to 10 ka', () => {
    expect(yearToMa(geologicScale.toYear(0))).toBeCloseTo(1000)
    expect(yearToMa(geologicScale.toYear(1))).toBeCloseTo(0.01)
  })
})
