import { describe, expect, it } from 'vitest'
import { eventAround, lifespan, parseEvent, parsePerson, personAround, timeWindow } from './history'

const leonardo = parsePerson([762, 'Leonardo da Vinci', 1452, 1519, 43.78, 10.92, 47.41, 0.98, 250])

describe('history dataset', () => {
  it('parses rows', () => {
    expect(leonardo.bornAt).toEqual({ lat: 43.78, lon: 10.92 })
    expect(leonardo.diedAt).toEqual({ lat: 47.41, lon: 0.98 })
    const rome = parseEvent([220, 'Rome', -752, 1, 41.89, 12.48, 344])
    expect(rome.kind).toBe('founded')
    expect(parsePerson([1, 'X', 100, null, null, null, 1, 2, 30]).bornAt).toBeNull()
  })

  it('widens the time window further from the present', () => {
    const now = 2026
    expect(timeWindow(2026, now)).toBe(10)
    expect(timeWindow(1492, now)).toBeCloseTo(26.7, 1)
    expect(timeWindow(-3000, now)).toBeCloseTo(251.3, 1)
    expect(timeWindow(-20_000, now)).toBe(500)
  })

  it('finds people alive around a year', () => {
    expect(personAround(leonardo, 1500, 0)).toBe(true)
    expect(personAround(leonardo, 1530, 0)).toBe(false)
    expect(personAround(leonardo, 1530, 20)).toBe(true)
    expect(personAround(parsePerson([1, 'No dates', null, null, 1, 1, null, null, 1]), 1500)).toBe(
      false,
    )
  })

  it('finds events around a year', () => {
    const e = parseEvent([1, 'Battle', 1415, 0, 50, 2, 40])
    expect(eventAround(e, 1420, 10)).toBe(true)
    expect(eventAround(e, 1500, 10)).toBe(false)
  })

  it('formats lifespans with BCE years', () => {
    expect(lifespan(leonardo)).toBe('1452–1519')
    // Astronomical -99 is 100 BCE; -43 is 44 BCE (Julius Caesar).
    expect(lifespan({ birth: -99, death: -43 })).toBe('100 BCE–44 BCE')
    expect(lifespan({ birth: 1950, death: null })).toBe('1950–')
  })
})
