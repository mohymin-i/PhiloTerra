/**
 * Country facts (self-hosted from Wikidata, see scripts/build-culture-data.ts)
 * and development indicators from the World Bank API (free, CORS-enabled,
 * cached for 30 days).
 */
import { DAY, fetchJson } from '../lib/fetcher'
import { dataUrl, loadOnce } from '../lib/selfHosted'

export interface CountryFacts {
  name: string
  capitals: string[]
  languages: string[]
  currencies: { code: string; name: string }[]
}

const countries = loadOnce(() =>
  fetchJson<Record<string, CountryFacts>>(dataUrl('culture/countries.json'), { ttlMs: 30 * DAY }),
)

/** Loads the country facts ahead of the first place (see LayerDef.preload). */
export const preloadCountries = () => countries()

/** Facts for an ISO 3166-1 alpha-2 code, or null for a code Wikidata has none for. */
export async function countryFacts(iso: string): Promise<CountryFacts | null> {
  return (await countries())[iso.toUpperCase()] ?? null
}

/** Flag emoji from an ISO code (regional indicator symbols). */
export function flagEmoji(iso: string): string {
  return [...iso.toUpperCase()]
    .map((c) => String.fromCodePoint(0x1f1e6 + c.charCodeAt(0) - 65))
    .join('')
}

export const INDICATORS = {
  population: 'SP.POP.TOTL',
  lifeExpectancy: 'SP.DYN.LE00.IN',
  gdpPerCapita: 'NY.GDP.PCAP.CD',
  urban: 'SP.URB.TOTL.IN.ZS',
} as const
export type Indicator = keyof typeof INDICATORS

export interface Point {
  year: number
  value: number
}

type WorldBankResponse = [unknown, { date: string; value: number | null }[] | null]

/** One indicator for a country, 1960 onwards, oldest first. */
export async function indicatorSeries(iso: string, indicator: Indicator): Promise<Point[]> {
  const url = `https://api.worldbank.org/v2/country/${iso}/indicator/${INDICATORS[indicator]}?format=json&per_page=100&date=1960:2100`
  const r = await fetchJson<WorldBankResponse>(url, { ttlMs: 30 * DAY })
  return (r[1] ?? [])
    .filter((d) => d.value != null)
    .map((d) => ({ year: Number(d.date), value: d.value! }))
    .sort((a, b) => a.year - b.year)
}

/** The latest value at or before `year` (or null if the series starts later). */
export function valueAt(series: Point[], year: number): Point | null {
  let best: Point | null = null
  for (const p of series) if (p.year <= Math.floor(year)) best = p
  return best
}

export function formatPopulation(n: number): string {
  if (n >= 1e9) return `${(n / 1e9).toFixed(2)} billion`
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)} million`
  if (n >= 1e3) return `${Math.round(n / 1e3).toLocaleString()} thousand`
  return Math.round(n).toLocaleString()
}
