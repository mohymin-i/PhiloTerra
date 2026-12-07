import { describe, expect, it } from 'vitest'
import { PERIODS, periodAt } from './periods'

describe('geologic periods', () => {
  it('names the period of a time', () => {
    expect(periodAt(66.5)?.name).toBe('Cretaceous')
    expect(periodAt(65.9)?.name).toBe('Paleogene')
    expect(periodAt(150)?.name).toBe('Jurassic')
    // ICS v2024/12 moved the base of the Cretaceous from 145 to 143.1 Ma.
    expect(periodAt(144)?.name).toBe('Jurassic')
    expect(periodAt(486)?.name).toBe('Ordovician')
    expect(periodAt(1)?.name).toBe('Quaternary')
    expect(periodAt(540)?.name).toBe('Ediacaran')
    expect(periodAt(700)).toBeNull()
  })

  it('run back from today without gaps', () => {
    expect(PERIODS[0].end).toBe(0)
    for (let i = 1; i < PERIODS.length; i++) expect(PERIODS[i].end).toBe(PERIODS[i - 1].start)
  })
})
