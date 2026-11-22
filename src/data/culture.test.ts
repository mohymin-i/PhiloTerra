import { describe, expect, it } from 'vitest'
import { flagEmoji, formatPopulation, valueAt } from './culture'

describe('culture helpers', () => {
  it('builds flag emoji from ISO codes', () => {
    expect(flagEmoji('it')).toBe('🇮🇹')
    expect(flagEmoji('JP')).toBe('🇯🇵')
  })

  it('finds the value at or before a year', () => {
    const s = [
      { year: 1960, value: 1 },
      { year: 1990, value: 2 },
      { year: 2020, value: 3 },
    ]
    expect(valueAt(s, 1995.5)?.value).toBe(2)
    expect(valueAt(s, 2030)?.value).toBe(3)
    expect(valueAt(s, 1950)).toBeNull()
  })

  it('formats populations', () => {
    expect(formatPopulation(1_417_000_000)).toBe('1.42 billion')
    expect(formatPopulation(58_915_656)).toBe('58.9 million')
    expect(formatPopulation(39_000)).toBe('39 thousand')
    expect(formatPopulation(812)).toBe('812')
  })
})
