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
    city?: string
    state?: string
    country?: string
    countrycode?: string
    type?: string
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

export function labelFor(p: PhotonFeature['properties']): string {
  const parts = [p.name, p.city, p.state, p.country].filter((x): x is string => !!x)
  return [...new Set(parts)].join(', ')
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
  return res.features.map(toResult)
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
    name: p ? labelFor(p) : null,
    countryCode: p?.countrycode?.toUpperCase() ?? null,
    city: p?.city ?? own('city'),
    state: p?.state ?? own('state'),
    country: p?.country ?? own('country'),
  }
}

/** Name for a clicked point, or null at sea / in unmapped areas. */
export async function reverseGeocode(lat: number, lon: number): Promise<string | null> {
  return (await reverseGeocodeDetails(lat, lon)).name
}
