import { describe, expect, it } from 'vitest'
import {
  byDate,
  eventAround,
  formatHistoricDate,
  lifespan,
  parseDate,
  parseEvent,
  parsePerson,
  personAround,
  timeWindow,
} from './history'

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

  it('finds events that may have happened around a year', () => {
    const church = parseEvent([1, 'Church', [1101, 1200], 1, 50, 2, 40])
    expect([1090, 1150, 1210, 1250].map((y) => eventAround(church, y, 20))).toEqual(
      [true, true, true, false], // prettier-ignore
    )
  })

  it('leaves out dates too vague to say anything about the time', () => {
    const altare = parseEvent([1, 'Altare della Patria', [1001, 2000], 1, 41.9, 12.5, 40])
    expect(eventAround(altare, 1492)).toBe(false)
    // Where time is counted in centuries, a millennium says something.
    const tomb = parseEvent([2, 'Tomb', [-2999, -2000], 1, 30, 31, 40])
    expect(eventAround(tomb, -2499)).toBe(true)
    const church = parseEvent([3, 'Church', [1401, 1500], 1, 41.9, 12.5, 40])
    expect(eventAround(church, 1492)).toBe(true)
  })

  it('puts rough dates after close ones', () => {
    const church = parseEvent([1, 'Church', [1401, 1500], 1, 50, 2, 40])
    const conclave = parseEvent([2, 'Conclave', 1492, 0, 50, 2, 40])
    const chapel = parseEvent([3, 'Chapel', [1470, 1479], 1, 50, 2, 40])
    const names = [church, conclave, chapel].sort(byDate(1492)).map((e) => e.name)
    expect(names).toEqual(['Chapel', 'Conclave', 'Church'])
  })

  it('says how closely a date is known', () => {
    const says = (cell: number | [number, number]) => formatHistoricDate(parseDate(cell))
    expect(says(1519)).toBe('1519')
    expect(says([1350, 1350])).toBe('c. 1350')
    expect(says([-469, -469])).toBe('c. 470 BCE')
    expect(says([1550, 1559])).toBe('1550s')
    expect(says([-558, -549])).toBe('550s BCE')
    expect(says([1101, 1200])).toBe('12th century')
    expect(says([-499, -400])).toBe('5th century BCE')
    expect(says([1, 100])).toBe('1st century')
    expect(says([-3999, -3000])).toBe('4th millennium BCE')
    expect(says([1135, 1138])).toBe('1135/1138')
    expect(says([-5, 1])).toBe('6 BCE/1')
  })

  it('formats lifespans, telling the living from those whose death went unrecorded', () => {
    const life = (birth: number | null, death: number | null) =>
      lifespan(
        {
          birth: birth === null ? null : parseDate(birth),
          death: death === null ? null : parseDate(death),
        },
        2026,
      )
    expect(lifespan(leonardo)).toBe('1452–1519')
    // Astronomical -99 is 100 BCE; -43 is 44 BCE (Julius Caesar).
    expect(life(-99, -43)).toBe('100 BCE–44 BCE')
    expect(life(1950, null)).toBe('1950–')
    expect(life(1200, null)).toBe('1200–?')
    expect(life(null, 1200)).toBe('?–1200')
  })
})
