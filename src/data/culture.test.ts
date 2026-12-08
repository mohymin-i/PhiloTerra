import { describe, expect, it } from 'vitest'
import { currenciesText, flagEmoji, formatPopulation, languagesText, valueAt } from './culture'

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

describe('official languages', () => {
  const facts = (languages: string[], regionalLanguages?: string[]) => ({
    name: 'A country',
    capitals: [],
    currencies: [],
    languages,
    ...(regionalLanguages && { regionalLanguages }),
  })

  it('list those of the whole country', () => {
    expect(languagesText(facts(['English', 'French']))).toBe('English, French')
  })

  it('add those official in only part of it', () => {
    expect(languagesText(facts(['English', 'Palauan'], ['Japanese']))).toBe(
      'English, Palauan; Japanese in part of the country',
    )
  })

  it('say so when each is official in only part of it, as Wikidata has the United States', () => {
    expect(languagesText(facts([], ['Hawaiian', 'Samoan', 'Spanish']))).toBe(
      'Hawaiian, Samoan and Spanish, each in part of the country',
    )
  })

  it('are left out when Wikidata gives none', () => {
    expect(languagesText(facts([]))).toBeNull()
  })
})

describe('currencies', () => {
  const euro = { code: 'EUR', name: 'euro' }
  const cfp = { code: 'XPF', name: 'CFP franc' }
  const facts = { name: 'France', capitals: [], languages: [], currencies: [euro] }

  it('show their codes, nationwide ones first', () => {
    expect(currenciesText(facts)).toBe('euro (EUR)')
    expect(currenciesText({ ...facts, regionalCurrencies: [cfp] })).toBe(
      'euro (EUR); CFP franc (XPF) in part of the country',
    )
  })

  it('are left out when Wikidata gives none in use', () => {
    expect(currenciesText({ ...facts, currencies: [] })).toBeNull()
  })
})
