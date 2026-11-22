/**
 * Wikipedia and Wikimedia Commons, through their free Action APIs (no key).
 * Coordinates are rounded to ~100 m so nearby clicks share cache entries.
 */
import { DAY, fetchJson } from './fetcher'
import { distanceKm } from './geo'

export const WIKI_LANG = 'en'

const coord = (lat: number, lon: number) => `${lat.toFixed(3)}|${lon.toFixed(3)}`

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
  fullurl?: string
  coordinates?: { lat: number; lon: number }[]
  thumbnail?: { source: string }
}

/** Wikipedia articles within `radiusM` metres (API maximum 10 km), nearest first. */
export async function nearbyArticles(
  lat: number,
  lon: number,
  radiusM = 10_000,
): Promise<Article[]> {
  const params = new URLSearchParams({
    action: 'query',
    format: 'json',
    formatversion: '2',
    origin: '*',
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
  const url = `https://${WIKI_LANG}.wikipedia.org/w/api.php?${params}`
  const res = await fetchJson<{ query?: { pages: GeoPage[] } }>(url, { ttlMs: 7 * DAY })
  return (res.query?.pages ?? [])
    .filter((p) => p.coordinates?.[0])
    .map((p) => {
      const c = p.coordinates![0]
      return {
        pageId: p.pageid,
        title: p.title,
        description: p.description,
        url: p.fullurl ?? `https://${WIKI_LANG}.wikipedia.org/?curid=${p.pageid}`,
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
  const params = new URLSearchParams({
    action: 'query',
    format: 'json',
    formatversion: '2',
    origin: '*',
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
  const url = `https://commons.wikimedia.org/w/api.php?${params}`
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

/** Link to an item's Wikipedia article, falling back to the Wikidata page. */
export function wikidataArticleUrl(qid: number): string {
  return `https://www.wikidata.org/wiki/Special:GoToLinkedPage/${WIKI_LANG}wiki/Q${qid}`
}
