/**
 * Place search and reverse geocoding through Photon (komoot), a free
 * OpenStreetMap geocoder that needs no key. Results are cached for 30 days.
 */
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

export interface PlaceDetails {
  /** Display name, or null at sea / in unmapped areas. */
  name: string | null
  countryCode: string | null
  /** English names of the areas around the point (any may be missing). */
  city?: string
  state?: string
  country?: string
}

/** Details for a point: display name, country and the areas it lies in. */
export async function reverseGeocodeDetails(lat: number, lon: number): Promise<PlaceDetails> {
  // Round to ~100 m so nearby clicks share a cache entry.
  const url = `${PHOTON}/reverse?lat=${lat.toFixed(3)}&lon=${lon.toFixed(3)}&lang=en`
  const res = await fetchJson<PhotonResponse>(url, { ttlMs: 30 * DAY })
  const p = res.features[0]?.properties
  // A result that is itself a city (or state, country) names it in `name`.
  const own = (type: string) => (p?.type === type ? p.name : undefined)
  return {
    name: (p && reverseLabel(p)) || null,
    countryCode: p?.countrycode?.toUpperCase() ?? null,
    city: p?.city ?? own('city'),
    state: p?.state ?? own('state'),
    country: p?.country ?? own('country'),
  }
}
