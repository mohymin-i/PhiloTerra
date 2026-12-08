/**
 * Place search and reverse geocoding through Photon (komoot), a free
 * OpenStreetMap geocoder that needs no key. Results are cached for 30 days.
 * Where nothing is mapped near a point, Natural Earth's country outlines
 * (countryAt) say which country it is in.
 */
import { countryAt, countryFacts } from '../data/culture'
import { DAY, fetchJson } from './fetcher'

const PHOTON = 'https://photon.komoot.io'

interface PhotonFeature {
  geometry: { coordinates: [number, number] }
  properties: {
    name?: string
    locality?: string
    district?: string
    city?: string
    state?: string
    country?: string
    countrycode?: string
    /** Photon's layer: house, street, locality, district, city, county, state, country, other. */
    type?: string
    osm_key?: string
    osm_value?: string
    extent?: [number, number, number, number]
  }
}

interface PhotonResponse {
  features: PhotonFeature[]
}

export interface GeocodeResult {
  label: string
  lat: number
  lon: number
  /** Suggested zoom for flying to this result. */
  zoom: number
}

const ZOOM_BY_TYPE: Record<string, number> = {
  country: 4,
  state: 6,
  county: 8,
  city: 10,
  district: 12,
  locality: 12,
}

const joinNames = (parts: (string | undefined)[]) =>
  [...new Set(parts.filter((x): x is string => !!x))].join(', ')

export function labelFor(p: PhotonFeature['properties']): string {
  return joinNames([p.name, p.city, p.state, p.country])
}

const AREA_TYPES = new Set(['locality', 'district', 'city', 'county', 'state', 'country'])

/** A landmark worth naming a point after: a peak, an island, a historic site, an attraction. */
function isLandmark(p: PhotonFeature['properties']): boolean {
  switch (p.osm_key) {
    case 'natural':
    case 'historic':
    case 'waterway':
      return true
    case 'place':
      return !['house', 'postcode', 'plot'].includes(p.osm_value ?? '')
    case 'tourism':
      return p.osm_value === 'attraction' || p.osm_value === 'museum'
    default:
      return false
  }
}

/**
 * The name of a clicked point. Photon returns the nearest object of any kind
 * (a ticket shop, a radio mast, a playground), so the point is named after
 * the area it is in, led by the object's own name only for areas and landmarks.
 */
export function reverseLabel(p: PhotonFeature['properties']): string {
  if (AREA_TYPES.has(p.type ?? '') || isLandmark(p)) {
    return joinNames([p.name, p.city, p.state, p.country])
  }
  return joinNames([p.locality ?? p.district, p.city, p.state, p.country])
}

function toResult(f: PhotonFeature): GeocodeResult {
  const [lon, lat] = f.geometry.coordinates
  return {
    label: labelFor(f.properties),
    lat,
    lon,
    zoom: ZOOM_BY_TYPE[f.properties.type ?? ''] ?? 13,
  }
}

export async function searchPlaces(query: string): Promise<GeocodeResult[]> {
  const q = query.trim()
  if (q.length < 2) return []
  const url = `${PHOTON}/api/?q=${encodeURIComponent(q)}&limit=6&lang=en`
  const res = await fetchJson<PhotonResponse>(url, { ttlMs: 30 * DAY })
  // Photon returns one place several times (a city's node and its boundary,
  // say); identical labels can't be told apart, so keep the first (best) one.
  const seen = new Set<string>()
  return res.features.map(toResult).filter((r) => !seen.has(r.label) && seen.add(r.label))
}

/**
 * How far around a point to look for the areas it lies in when nothing is
 * mapped within 1 km of it (Photon's own reach).
 */
const AREA_SEARCH_KM = 10

export interface PlaceDetails {
  /** Display name, or null where nothing is mapped nearby (open sea, empty desert, ice). */
  name: string | null
  countryCode: string | null
  /** English names of the areas around the point (any may be missing). */
  city?: string
  state?: string
  country?: string
  /**
   * With nothing mapped within 1 km and no country's outline around the
   * point (disputed land), the countries of the places within
   * AREA_SEARCH_KM, when there is more than one: the point lies near their
   * border, too far from any place to tell which side.
   */
  borderOf?: string[]
}

/** Details for a point: display name, country and the areas it lies in. */
export async function reverseGeocodeDetails(lat: number, lon: number): Promise<PlaceDetails> {
  // Round to ~100 m so nearby clicks share a cache entry.
  const url = `${PHOTON}/reverse?lat=${lat.toFixed(3)}&lon=${lon.toFixed(3)}&lang=en`
  const res = await fetchJson<PhotonResponse>(url, { ttlMs: 30 * DAY })
  const p = res.features[0]?.properties
  if (!p) {
    // Farmland, forest and desert can lie more than 1 km from anything
    // mapped. The areas the places further out share are the point's too.
    const [around, iso] = await Promise.all([
      fetchJson<PhotonResponse>(`${url}&radius=${AREA_SEARCH_KM}&limit=5`, { ttlMs: 30 * DAY }),
      countryAt(lat, lon),
    ])
    const area = sharedArea(around.features.map((f) => f.properties))
    // The places may lie across a border, or be none: the outline that
    // holds the point names its country, where there is one.
    if (!iso || iso === area.countryCode) return area
    const country = (await countryFacts(iso))?.name
    return { name: country ?? null, countryCode: iso, country }
  }
  // A result that is itself a city (or state, country) names it in `name`.
  const own = (type: string) => (p.type === type ? p.name : undefined)
  return {
    name: reverseLabel(p) || null,
    countryCode: p.countrycode?.toUpperCase() ?? null,
    city: p.city ?? own('city'),
    state: p.state ?? own('state'),
    country: p.country ?? own('country'),
  }
}

/**
 * The areas a set of places around a point all lie in: a country, and a
 * state if they agree on one. Their towns are left out, as they may be
 * kilometres from the point.
 */
function sharedArea(places: PhotonFeature['properties'][]): PlaceDetails {
  const shared = (key: 'countrycode' | 'country' | 'state') => {
    const values = new Set(places.map((p) => p[key]))
    return values.size === 1 ? [...values][0] : undefined
  }
  const code = shared('countrycode')
  if (!code) {
    const countries = [...new Set(places.map((p) => p.country).filter((c) => c !== undefined))]
    return { name: null, countryCode: null, ...(countries.length > 1 && { borderOf: countries }) }
  }
  const state = shared('state')
  const country = shared('country')
  return {
    name: joinNames([state, country]) || null,
    countryCode: code.toUpperCase(),
    state,
    country,
  }
}
