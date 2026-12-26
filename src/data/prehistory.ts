/**
 * Early humans, self-hosted in public/data/prehistory/ (built by
 * scripts/build-prehistory-data.ts): fossils and stone-tool cultures by site
 * (ROAD, with early American and Australian sites from their papers), and
 * sites with radiocarbon dates (p3k14c). Ages are in years before 1950, each
 * find's as the span it may date to.
 */
import { DAY, fetchJson } from '../lib/fetcher'
import { distanceKm } from '../lib/geo'
import { dataUrl, loadOnce } from '../lib/selfHosted'
import { BP_REFERENCE_YEAR } from '../time/time'

/** The humans and earlier relatives fossils are told apart into, and their colours on the map. */
export const SPECIES = {
  sapiens: { name: 'Homo sapiens', color: '#e0443e' },
  neanderthal: { name: 'Neanderthals', color: '#2f7fd6' },
  denisovan: { name: 'Denisovans', color: '#1fa39a' },
  floresiensis: { name: 'Homo floresiensis', color: '#e07bc0' },
  luzonensis: { name: 'Homo luzonensis', color: '#a34d8f' },
  naledi: { name: 'Homo naledi', color: '#8a6fe0' },
  heidelbergensis: { name: 'Homo heidelbergensis', color: '#5b9e3a' },
  antecessor: { name: 'Homo antecessor', color: '#9bbf3c' },
  erectus: { name: 'Homo erectus', color: '#e08a1e' },
  habilis: { name: 'Homo habilis', color: '#c9a227' },
  paranthropus: { name: 'Paranthropus', color: '#8c6239' },
  australopithecus: { name: 'Australopithecus', color: '#6b4a3a' },
} as const
/** The map's other dots: stone tools, and radiocarbon dates. */
export const TOOLS_COLOR = '#5c6b7a'
export const DATED_COLOR = '#b98a4e'
export type Species = keyof typeof SPECIES

export interface Find {
  /** Whose fossil it is, or for a site known by its paper, who was there. */
  species: Species | null
  /** The tools' culture, or what was found. */
  what: string | null
  /** Oldest and youngest it may be, years before 1950. */
  from: number
  to: number
}

export interface EarlySite {
  name: string
  lat: number
  lon: number
  finds: Find[]
  /** The paper behind it, for sites added by hand. */
  doi: string | null
  /** Its age is questioned by other researchers. */
  debated: boolean
}

export interface DatedSite {
  name: string
  lat: number
  lon: number
  /** The spans its radiocarbon dates fall in (95% ranges, joined where they overlap). */
  spans: [from: number, to: number][]
}

type SiteRow = [
  string,
  number,
  number,
  [Species | null, string | null, number, number][],
  string?,
  number?,
]
type DatedRow = [string, number, number, [number, number][]]

export const loadEarlySites = loadOnce(async (): Promise<EarlySite[]> => {
  const rows = await fetchJson<SiteRow[]>(dataUrl('prehistory/sites.json'), { ttlMs: DAY })
  return rows.map(([name, lat, lon, finds, doi, debated]) => ({
    name,
    lat,
    lon,
    finds: finds.map(([species, what, from, to]) => ({ species, what, from, to })),
    doi: doi ?? null,
    debated: debated === 1,
  }))
})

export const loadDatedSites = loadOnce(async (): Promise<DatedSite[]> => {
  const rows = await fetchJson<DatedRow[]>(dataUrl('prehistory/dated.json'), { ttlMs: DAY })
  return rows.map(([name, lat, lon, spans]) => ({ name, lat, lon, spans }))
})

export const yearsBefore1950 = (year: number) => BP_REFERENCE_YEAR - year

/**
 * How far either side of the moment a radiocarbon date still counts (years):
 * each says someone was there once, not that no one was a century later.
 */
export function datedWindow(bp: number): number {
  return Math.max(200, bp * 0.01)
}

/** Whether a find may date to a moment (years before 1950). */
export const spansMoment = (f: { from: number; to: number }, bp: number) =>
  f.to <= bp && bp <= f.from

/** The species with fossils that may date to a moment, in SPECIES' order. */
export function speciesAt(sites: EarlySite[], bp: number): Species[] {
  const found = new Set<Species>()
  for (const s of sites) {
    for (const f of s.finds) if (f.species && spansMoment(f, bp)) found.add(f.species)
  }
  return (Object.keys(SPECIES) as Species[]).filter((s) => found.has(s))
}

/** The items within `radiusKm` of a point, nearest first. */
export function sitesNear<T extends { lat: number; lon: number }>(
  sites: T[],
  lat: number,
  lon: number,
  radiusKm: number,
): (T & { distanceKm: number })[] {
  return sites
    .map((s) => ({ ...s, distanceKm: distanceKm(lat, lon, s.lat, s.lon) }))
    .filter((s) => s.distanceKm <= radiusKm)
    .sort((a, b) => a.distanceKm - b.distanceKm)
}

/** "about 1.8 million years ago", "45,000–40,000 years ago", "3.2–2.9 million years ago" */
export function formatSpan({ from, to }: { from: number; to: number }): string {
  if (to >= 1_000_000) {
    const [a, b] = [from, to].map((n) => String(Number((n / 1e6).toFixed(2))))
    return `${a === b ? a : `${a}–${b}`} million years ago`
  }
  // To the precision such dates have: two or three figures.
  const round = (n: number) => {
    const step = n >= 100_000 ? 1000 : 100
    return Math.round(n / step) * step
  }
  const [a, b] = [round(from), round(to)]
  if (a === b) return `about ${a.toLocaleString('en')} years ago`
  const older = a >= 1_000_000 ? `${Number((a / 1e6).toFixed(2))} million` : a.toLocaleString('en')
  return `${older}–${b.toLocaleString('en')} years ago`
}

export const findName = (f: Find) =>
  [f.species && SPECIES[f.species].name, f.what].filter(Boolean).join(': ')
