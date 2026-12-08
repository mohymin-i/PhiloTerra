import { describe, expect, it, vi } from 'vitest'
import { data, fs } from '../worlds/testData'
import {
  countryAt,
  currenciesText,
  flagEmoji,
  formatPopulation,
  languagesText,
  valueAt,
} from './culture'

// The self-hosted files, read from public/data.
vi.mock('../lib/fetcher', () => ({
  DAY: 86_400_000,
  fetchJson: async (url: string) =>
    JSON.parse(new TextDecoder().decode(fs.readFileSync(data(url)))),
}))
vi.mock('../lib/selfHosted', async (actual) => ({
  ...(await actual<typeof import('../lib/selfHosted')>()),
  dataUrl: (path: string) => path,
}))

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

describe('the country a point lies in, by its outline', () => {
  it('finds countries where nothing is mapped for kilometres', async () => {
    expect(await countryAt(25, 20)).toBe('LY') // the Libyan Desert
    expect(await countryAt(20, 50)).toBe('SA') // the Rub' al Khali
    expect(await countryAt(75, -40)).toBe('GL') // Greenland's ice sheet
    expect(await countryAt(-25, 130)).toBe('AU') // the Gibson Desert
    expect(await countryAt(64, 100)).toBe('RU') // Siberia
  })

  it('tells neighbours apart away from their borders, and keeps holes out', async () => {
    expect(await countryAt(46.9, 2.4)).toBe('FR')
    expect(await countryAt(-26.5, 28.3)).toBe('ZA') // around Lesotho…
    expect(await countryAt(-29.5, 28.2)).toBe('LS') // …which is a hole in South Africa
  })

  it('finds none at sea, in Antarctica or where the holder is disputed', async () => {
    expect(await countryAt(30, -40)).toBeNull() // the mid-Atlantic
    expect(await countryAt(-80, 0)).toBeNull()
    expect(await countryAt(35.25, 33.6)).toBeNull() // Northern Cyprus
  })
})
