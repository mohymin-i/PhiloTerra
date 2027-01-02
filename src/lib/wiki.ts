/**
 * Wikipedia, Wikidata and Wikimedia Commons, through their free Action APIs
 * (no key). Coordinates are rounded to ~100 m so nearby clicks share cache entries.
 */
import { DAY, fetchJson, ServiceError, type FetchOptions } from './fetcher'
import { distanceKm } from './geo'

const WIKI_LANG = 'en'
const WIKIPEDIA = `https://${WIKI_LANG}.wikipedia.org`
const WIKIPEDIA_API = `${WIKIPEDIA}/w/api.php`
const WIKIDATA_API = 'https://www.wikidata.org/w/api.php'

/** Error codes Wikimedia gives when it is busy, not when the request is wrong. */
const BUSY = new Set(['cirrussearch-too-busy-error', 'maxlag', 'ratelimited', 'readonly'])

/** Wikimedia's APIs report failures in an HTTP 200 answer: throw them, so they aren't cached. */
export function checkWikimedia(data: unknown): void {
  const error = (data as { error?: { code?: string; info?: string } } | null)?.error
  if (!error) return
  throw new ServiceError(`Wikimedia API: ${error.info ?? error.code}`, BUSY.has(error.code ?? ''))
}

/** fetchJson for Wikimedia's APIs. */
const fetchWiki = <T>(url: string, opts: Omit<FetchOptions, 'check'>) =>
  fetchJson<T>(url, { ...opts, check: checkWikimedia })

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
  /** Length of the article's text in words, if the search index has it (new pages may not be in it yet). */
  words?: number
}

interface GeoPage {
  pageid: number
  title: string
  description?: string
  fullurl: string
  coordinates?: { lat: number; lon: number }[]
  thumbnail?: { source: string }
}

/** Articles asked for around a place; at most the search API's 50 per request, for their lengths. */
const NEARBY_LIMIT = 30

/** Wikipedia articles within `radiusM` metres (API maximum 10 km), nearest first, with their lengths. */
export async function nearbyArticles(
  lat: number,
  lon: number,
  radiusM = 10_000,
): Promise<Article[]> {
  const url = queryUrl(WIKIPEDIA_API, {
    generator: 'geosearch',
    ggscoord: coord(lat, lon),
    ggsradius: String(radiusM),
    ggslimit: String(NEARBY_LIMIT),
    prop: 'coordinates|pageimages|description|info',
    inprop: 'url',
    piprop: 'thumbnail',
    pithumbsize: '120',
    colimit: 'max',
  })
  const res = await fetchWiki<{ query?: { pages: GeoPage[] } }>(url, { ttlMs: 7 * DAY })
  const pages = (res.query?.pages ?? []).filter((p) => p.coordinates?.[0])
  const words = await wordCounts(pages.map((p) => p.pageid))
  return pages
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
        words: words.get(p.pageid),
      }
    })
    .sort((a, b) => a.distanceKm - b.distanceKm)
}

/** The length in words of each article, from the search index, in one request (up to 50 pages). */
async function wordCounts(pageIds: number[]): Promise<Map<number, number>> {
  if (pageIds.length === 0) return new Map()
  const url = queryUrl(WIKIPEDIA_API, {
    list: 'search',
    srsearch: `pageid:${pageIds.join('|')}`,
    srprop: 'wordcount',
    srlimit: '50',
  })
  type Res = { query?: { search: { pageid: number; wordcount: number }[] } }
  const res = await fetchWiki<Res>(url, { ttlMs: 7 * DAY })
  return new Map(res.query?.search.map((r) => [r.pageid, r.wordcount]))
}

/** Articles shorter than about this many words are stubs: listed apart, not recommended. */
export const SHORT_ARTICLE_WORDS = 200

/** How many of the nearest articles are recommended. */
export const RECOMMENDED_NEARBY = 2

export interface NearbyChoice {
  /** The nearest articles that aren't stubs. */
  recommended: Article[]
  /** The other articles that aren't stubs, nearest first. */
  more: Article[]
  /** Stubs (under SHORT_ARTICLE_WORDS words), nearest first. */
  short: Article[]
}

/**
 * Splits articles (nearest first) into the nearest few worth reading, the
 * rest, and the stubs. An article whose length isn't known isn't known to be
 * a stub, so it is kept with the others. `skip` leaves out articles shown
 * elsewhere, by page id (the region's own, the historical state's).
 */
export function chooseNearby(
  articles: Article[],
  skip: readonly number[] = [],
  count = RECOMMENDED_NEARBY,
): NearbyChoice {
  const shown = articles.filter((a) => !skip.includes(a.pageId))
  const isShort = (a: Article) => a.words !== undefined && a.words < SHORT_ARTICLE_WORDS
  const long = shown.filter((a) => !isShort(a))
  return {
    recommended: long.slice(0, count),
    more: long.slice(count),
    short: shown.filter(isShort),
  }
}

/** An English Wikipedia article, without a place of its own. */
export interface TitledArticle {
  pageId: number
  title: string
  description?: string
  url: string
  thumbnail?: string
}

/** The article on the state or province a place lies in, or on its country. */
export interface RegionArticle extends TitledArticle {
  /** Whether it is the state's (or province's) article, or the country's, for want of one. */
  level: 'state' | 'country'
}

/** Wikidata's search, for item ids ("Q30"), best match first. */
async function searchItems(query: string, limit: number, ttlMs: number): Promise<string[]> {
  const url = queryUrl(WIKIDATA_API, {
    list: 'search',
    srsearch: query,
    srlimit: String(limit),
    srprop: '',
  })
  const res = await fetchWiki<{ query?: { search: { title: string }[] } }>(url, { ttlMs })
  return res.query?.search.map((r) => r.title) ?? []
}

interface WikidataEntity {
  labels?: Record<string, { value: string }>
  aliases?: Record<string, { value: string }[]>
  sitelinks?: Record<string, { title: string }>
}

/**
 * For comparing names: case, accents, spacing and typographic marks set
 * aside ("Ile-de-France" is "Île-de-France", "Hawke’s Bay" is "Hawke's Bay").
 */
export function sameName(a: string, b: string): boolean {
  const norm = (s: string) =>
    s
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .replace(/[‘’ʼ`´]/g, "'")
      .replace(/\p{Pd}/gu, '-')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim()
  return norm(a) === norm(b)
}

/** Whether an item is called `name` in English (or in the label shared by all languages). */
export function isCalled(entity: WikidataEntity, name: string): boolean {
  const names = [
    ...Object.values(entity.labels ?? {}).map((l) => l.value),
    ...Object.values(entity.aliases ?? {}).flatMap((list) => list.map((a) => a.value)),
  ]
  return names.some((n) => sameName(n, name))
}

const ISO_COUNTRY = /^[A-Z]{2}$/

/**
 * The article on the state or province named `state` in the country with
 * ISO code `countryCode`, or on the country where there is no state or no
 * article on it. Wikidata finds it: the items with an ISO 3166-2 code (P300:
 * states, provinces, regions) in that country with that name in English.
 * Some codes belong to more than one item (the Netherlands and the Kingdom
 * of the Netherlands): a state may lie in any of them, and the best match
 * stands for the country. Null if the country isn't known to Wikidata or
 * has no English article.
 */
export async function regionArticle(
  state: string | undefined,
  countryCode: string,
): Promise<RegionArticle | null> {
  if (!ISO_COUNTRY.test(countryCode)) return null
  const countries = await searchItems(`haswbstatement:P297=${countryCode}`, 5, 365 * DAY)
  const country = countries[0]
  if (!country) return null
  const inCountry = countries.map((id) => `P17=${id}`).join('|')
  const name = state?.replace(/["\\]/g, '').trim()
  const candidates = name
    ? await searchItems(`"${name}" haswbstatement:${inCountry} haswbstatement:P300`, 5, 30 * DAY)
    : []
  const url = `${WIKIDATA_API}?${new URLSearchParams({
    action: 'wbgetentities',
    format: 'json',
    origin: '*',
    ids: [...new Set([...candidates, country])].join('|'),
    props: 'labels|aliases|sitelinks',
    languages: `${WIKI_LANG}|mul`,
    sitefilter: `${WIKI_LANG}wiki`,
  })}`
  const { entities } = await fetchWiki<{ entities: Record<string, WikidataEntity> }>(url, {
    ttlMs: 30 * DAY,
  })
  const enwiki = (id: string) => entities[id]?.sitelinks?.[`${WIKI_LANG}wiki`]?.title
  // A search matches words anywhere in an item: only one called by the state's name will do.
  const own = candidates.find((id) => enwiki(id) && isCalled(entities[id], name!))
  const title = own ? enwiki(own) : enwiki(country)
  if (!title) return null
  const article = await articleByTitle(title)
  return article && { ...article, level: own ? 'state' : 'country' }
}

/**
 * The English Wikipedia article with a title, following redirects (articles
 * get renamed; the link goes to the section, where a redirect names one).
 * Null if there is none.
 */
export async function articleByTitle(title: string): Promise<TitledArticle | null> {
  const info = queryUrl(WIKIPEDIA_API, {
    titles: title,
    redirects: '1',
    prop: 'pageimages|description|info',
    inprop: 'url',
    piprop: 'thumbnail',
    pithumbsize: '120',
  })
  type Page = Omit<GeoPage, 'coordinates'> & { missing?: boolean; invalid?: boolean }
  type Res = { query?: { redirects?: { tofragment?: string }[]; pages?: Page[] } }
  const { query } = await fetchWiki<Res>(info, { ttlMs: 7 * DAY })
  const page = query?.pages?.[0]
  if (!page || page.missing || page.invalid) return null
  const section = query?.redirects?.at(-1)?.tofragment
  return {
    pageId: page.pageid,
    title: page.title,
    description: page.description,
    url: section ? articleUrl(page.title, section) : page.fullurl,
    thumbnail: page.thumbnail?.source,
  }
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
    // Commons says "Unknown author" twice, once hidden.
    .replace(/^(.+)\1$/, '$1')
  return text || undefined
}

function photoOf({ title, imageinfo }: CommonsPage): Photo | null {
  const info = imageinfo?.[0]
  if (!info?.thumburl) return null
  return {
    title: title.replace(/^File:/, '').replace(/\.[a-z0-9]+$/i, ''),
    thumbUrl: info.thumburl,
    pageUrl: info.descriptionurl,
    width: info.thumbwidth,
    height: info.thumbheight,
    artist: plainText(info.extmetadata?.Artist?.value),
    license: plainText(info.extmetadata?.LicenseShortName?.value),
  }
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
  const res = await fetchWiki<{ query?: { pages: CommonsPage[] } }>(url, { ttlMs: 7 * DAY })
  return (res.query?.pages ?? []).flatMap((p) => photoOf(p) ?? [])
}

/** A file on Wikimedia Commons by name, at least `width` px wide if it is that big, with its credit. */
export async function commonsFile(name: string, width = 640): Promise<Photo> {
  const url = queryUrl('https://commons.wikimedia.org/w/api.php', {
    titles: `File:${name}`,
    prop: 'imageinfo',
    iiprop: 'url|extmetadata',
    iiurlwidth: String(width),
    iiextmetadatafilter: 'Artist|LicenseShortName',
  })
  const res = await fetchWiki<{ query?: { pages: CommonsPage[] } }>(url, { ttlMs: 7 * DAY })
  const photo = res.query?.pages[0] && photoOf(res.query.pages[0])
  if (!photo) throw new Error(`Wikimedia Commons has no file "${name}"`)
  return photo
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
  const url = queryUrl(WIKIPEDIA_API, {
    redirects: '1',
    titles: candidates.map((c) => c.title).join('|'),
  })
  return pickNatureLinks(candidates, await fetchWiki<TitleQuery>(url, { ttlMs: 30 * DAY }))
}

/** Wikipedia's search for a name (for names that may not be article titles). */
export function searchUrl(query: string): string {
  return `${WIKIPEDIA}/wiki/Special:Search?search=${encodeURIComponent(query)}`
}

/** Link to an item's Wikipedia article (Wikidata sends it to its own page if there is none). */
export function wikidataArticleUrl(qid: number): string {
  return `https://www.wikidata.org/wiki/Special:GoToLinkedPage/${WIKI_LANG}wiki/Q${qid}`
}
