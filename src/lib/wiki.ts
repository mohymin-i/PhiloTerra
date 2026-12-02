/**
 * Wikipedia and Wikimedia Commons, through their free Action APIs (no key).
 * Coordinates are rounded to ~100 m so nearby clicks share cache entries.
 */
import { DAY, fetchJson } from './fetcher'
import { distanceKm } from './geo'

const WIKI_LANG = 'en'
const WIKIPEDIA = `https://${WIKI_LANG}.wikipedia.org`

const coord = (lat: number, lon: number) => `${lat.toFixed(3)}|${lon.toFixed(3)}`

/** An Action API query URL: JSON (format version 2), open to anonymous cross-origin requests. */
function queryUrl(api: string, params: Record<string, string>): string {
  const all = { action: 'query', format: 'json', formatversion: '2', origin: '*', ...params }
  return `${api}?${new URLSearchParams(all)}`
}

export interface Article {
  pageId: number
  title: string
  description?: string
  url: string
  thumbnail?: string
  lat: number
  lon: number
  distanceKm: number
}

interface GeoPage {
  pageid: number
  title: string
  description?: string
  fullurl: string
  coordinates?: { lat: number; lon: number }[]
  thumbnail?: { source: string }
}

/** Wikipedia articles within `radiusM` metres (API maximum 10 km), nearest first. */
export async function nearbyArticles(
  lat: number,
  lon: number,
  radiusM = 10_000,
): Promise<Article[]> {
  const url = queryUrl(`${WIKIPEDIA}/w/api.php`, {
    generator: 'geosearch',
    ggscoord: coord(lat, lon),
    ggsradius: String(radiusM),
    ggslimit: '30',
    prop: 'coordinates|pageimages|description|info',
    inprop: 'url',
    piprop: 'thumbnail',
    pithumbsize: '120',
    colimit: 'max',
  })
  const res = await fetchJson<{ query?: { pages: GeoPage[] } }>(url, { ttlMs: 7 * DAY })
  return (res.query?.pages ?? [])
    .filter((p) => p.coordinates?.[0])
    .map((p) => {
      const c = p.coordinates![0]
      return {
        pageId: p.pageid,
        title: p.title,
        description: p.description,
        url: p.fullurl,
        thumbnail: p.thumbnail?.source,
        lat: c.lat,
        lon: c.lon,
        distanceKm: distanceKm(lat, lon, c.lat, c.lon),
      }
    })
    .sort((a, b) => a.distanceKm - b.distanceKm)
}

export interface Photo {
  title: string
  thumbUrl: string
  pageUrl: string
  width: number
  height: number
  artist?: string
  license?: string
}

interface CommonsPage {
  title: string
  imageinfo?: {
    thumburl: string
    thumbwidth: number
    thumbheight: number
    descriptionurl: string
    extmetadata?: Record<string, { value: string } | undefined>
  }[]
}

/** Strips HTML from Commons metadata (artist names often come as links). */
export function plainText(html: string | undefined): string | undefined {
  if (!html) return undefined
  const text = html
    .replace(/<[^>]*>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim()
  return text || undefined
}

/** Geotagged photos from Wikimedia Commons near a point. */
export async function nearbyPhotos(lat: number, lon: number, radiusM = 2000): Promise<Photo[]> {
  const url = queryUrl('https://commons.wikimedia.org/w/api.php', {
    generator: 'geosearch',
    ggscoord: coord(lat, lon),
    ggsradius: String(radiusM),
    ggslimit: '24',
    ggsnamespace: '6',
    prop: 'imageinfo',
    iiprop: 'url|extmetadata',
    iiurlwidth: '320',
    iiextmetadatafilter: 'Artist|LicenseShortName',
  })
  const res = await fetchJson<{ query?: { pages: CommonsPage[] } }>(url, { ttlMs: 7 * DAY })
  return (res.query?.pages ?? []).flatMap((p) => {
    const info = p.imageinfo?.[0]
    if (!info?.thumburl) return []
    return [
      {
        title: p.title.replace(/^File:/, '').replace(/\.[a-z0-9]+$/i, ''),
        thumbUrl: info.thumburl,
        pageUrl: info.descriptionurl,
        width: info.thumbwidth,
        height: info.thumbheight,
        artist: plainText(info.extmetadata?.Artist?.value),
        license: plainText(info.extmetadata?.LicenseShortName?.value),
      },
    ]
  })
}

export type NatureTopic = 'geology' | 'flora' | 'fauna'

export interface NatureLink {
  topic: NatureTopic
  /** Article title, with " § Section" when the link goes to a section. */
  label: string
  url: string
}

/** Title patterns for each topic, best first ("Fauna of Kenya" redirects to "Wildlife of Kenya"). */
const NATURE_PATTERNS: [NatureTopic, string][] = [
  ['geology', 'Geology of'],
  ['flora', 'Flora of'],
  ['fauna', 'Fauna of'],
  ['fauna', 'Wildlife of'],
]

/** Characters a MediaWiki title can't contain (and "|" would split the query). */
const NOT_IN_TITLES = /[#<>[\]{}|]/

/** The API's limit on titles per query. */
const MAX_TITLES = 50

export interface NatureCandidate {
  topic: NatureTopic
  area: string
  title: string
}

/**
 * Titles to try for the areas a place lies in, most specific first (city,
 * state, country): "Geology of California", "Flora of the United States"…
 * Some countries need "the", so both forms are tried.
 */
export function natureCandidates(areas: (string | null | undefined)[]): NatureCandidate[] {
  const names = [...new Set(areas.filter((a): a is string => !!a && !NOT_IN_TITLES.test(a)))]
  return names
    .flatMap((area) =>
      NATURE_PATTERNS.flatMap(([topic, prefix]) =>
        [`${prefix} ${area}`, `${prefix} the ${area}`].map((title) => ({ topic, area, title })),
      ),
    )
    .slice(0, MAX_TITLES)
}

export interface TitleQuery {
  query?: {
    normalized?: { from: string; to: string }[]
    redirects?: { from: string; to: string; tofragment?: string }[]
    pages?: { title: string; missing?: boolean; invalid?: boolean }[]
  }
}

/** A Wikipedia article by its title (an interlanguage title like "de:Berlin" goes to that Wikipedia). */
export function articleUrl(title: string, section?: string): string {
  const part = (s: string) => encodeURIComponent(s.replace(/ /g, '_'))
  return `${WIKIPEDIA}/wiki/${part(title)}${section ? `#${part(section)}` : ''}`
}

/**
 * The articles that exist among the candidates, following redirects
 * (including to a section, e.g. "Geography of Kenya § Geology"), at most
 * `perTopic` per topic, most specific area first.
 */
export function pickNatureLinks(
  candidates: NatureCandidate[],
  res: TitleQuery,
  perTopic = 2,
): NatureLink[] {
  const q = res.query ?? {}
  const normalized = new Map(q.normalized?.map((n) => [n.from, n.to]))
  const redirects = new Map(q.redirects?.map((r) => [r.from, r]))
  const existing = new Set(q.pages?.filter((p) => !p.missing && !p.invalid).map((p) => p.title))
  const areas = new Set(candidates.map((c) => c.area))
  const seen = new Set<string>()
  const count: Record<NatureTopic, number> = { geology: 0, flora: 0, fauna: 0 }
  const links: NatureLink[] = []
  for (const c of candidates) {
    if (count[c.topic] >= perTopic) continue
    const title = normalized.get(c.title) ?? c.title
    const redirect = redirects.get(title)
    const target = redirect?.to ?? title
    const section = redirect?.tofragment
    if (!existing.has(target)) continue
    // A redirect to the area's own article says nothing about its nature.
    if (!section && areas.has(target)) continue
    // Two candidates can land on one article (Fauna of Kenya → Wildlife of Kenya).
    const key = `${c.topic}:${target}`
    if (seen.has(key)) continue
    seen.add(key)
    count[c.topic]++
    links.push({
      topic: c.topic,
      label: section ? `${target} § ${section}` : target,
      url: articleUrl(target, section),
    })
  }
  return links
}

/** Wikipedia articles on the geology, flora and fauna of a place's areas (one request). */
export async function natureArticles(areas: (string | null | undefined)[]): Promise<NatureLink[]> {
  const candidates = natureCandidates(areas)
  if (candidates.length === 0) return []
  const url = queryUrl(`${WIKIPEDIA}/w/api.php`, {
    redirects: '1',
    titles: candidates.map((c) => c.title).join('|'),
  })
  return pickNatureLinks(candidates, await fetchJson<TitleQuery>(url, { ttlMs: 30 * DAY }))
}

/** Wikipedia's search for a name (for names that may not be article titles). */
export function searchUrl(query: string): string {
  return `${WIKIPEDIA}/wiki/Special:Search?search=${encodeURIComponent(query)}`
}

/** Link to an item's Wikipedia article (Wikidata sends it to its own page if there is none). */
export function wikidataArticleUrl(qid: number): string {
  return `https://www.wikidata.org/wiki/Special:GoToLinkedPage/${WIKI_LANG}wiki/Q${qid}`
}
