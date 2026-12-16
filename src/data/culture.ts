/**
 * Country facts (self-hosted from Wikidata, see scripts/build-culture-data.ts),
 * the country a point lies in where the geocoder finds nothing (self-hosted
 * Natural Earth outlines, scripts/build-country-shapes.ts), and development
 * indicators from the World Bank API (free, CORS-enabled, cached for 30 days).
 */
import { DAY, fetchJson } from '../lib/fetcher'
import { bbox, inBox, inPart, polygonParts } from '../lib/polygons'
import { dataUrl, loadOnce } from '../lib/selfHosted'
import { topoFeatures, type Topology } from './topojson'

export interface CountryFacts {
  name: string
  capitals: string[]
  /** Official (or recognized) languages for the whole country. */
  languages: string[]
  /** Those official in only part of it (Hawaiian, in Hawaii), when there are any. */
  regionalLanguages?: string[]
  /** Currencies in use, the ones Wikidata gives no end for. */
  currencies: Currency[]
  /** Those of only part of the country (the CFP franc, in French Polynesia), when there are any. */
  regionalCurrencies?: Currency[]
}

export interface Currency {
  code: string
  name: string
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

/** Each country's outline parts, with their boxes to rule most out at once. */
const countryShapes = loadOnce(async () => {
  const topology = await fetchJson<Topology<{ ISO: string }>>(
    dataUrl('culture/country-shapes.json'),
    { ttlMs: 30 * DAY },
  )
  return topoFeatures(topology, 'countries').features.flatMap((f) =>
    polygonParts(f.geometry).map((rings) => ({
      iso: f.properties.ISO,
      rings,
      box: bbox(rings[0]),
    })),
  )
})

/**
 * The ISO code of the country whose outline holds a point, by Natural
 * Earth's de facto borders, or null: at sea, in Antarctica or in land
 * whose holder is disputed.
 */
export async function countryAt(lat: number, lon: number): Promise<string | null> {
  for (const { iso, rings, box } of await countryShapes()) {
    if (inBox([lon, lat], box) && inPart(lon, lat, rings)) return iso
  }
  return null
}

const AND = new Intl.ListFormat('en-GB', { type: 'conjunction' })

/** "A, B and C", in the app's style (no comma before "and"). */
export const andList = (names: string[]) => AND.format(names)

/**
 * Names for the whole country, then those for only part of it ("Dutch,
 * English; Papiamento in part of the country"), or null with neither.
 */
function byReachText(whole: string[], partly: string[]): string | null {
  const nationwide = whole.length > 0 ? whole.join(', ') : null
  const regional =
    partly.length === 0
      ? null
      : partly.length === 1
        ? `${partly[0]} in part of the country`
        : `${andList(partly)}, each in part of the country`
  return nationwide && regional ? `${nationwide}; ${regional}` : (nationwide ?? regional)
}

/**
 * A country's official languages in words (Wikidata gives the United
 * States only regional ones), or null if it gives none at all.
 */
export const languagesText = (f: CountryFacts) =>
  byReachText(f.languages, f.regionalLanguages ?? [])

const currencyName = (c: Currency) => `${c.name} (${c.code})`

/** A country's currencies in words ("euro (EUR); CFP franc (XPF) in part of the country"), or null. */
export const currenciesText = (f: CountryFacts) =>
  byReachText(f.currencies.map(currencyName), (f.regionalCurrencies ?? []).map(currencyName))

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
