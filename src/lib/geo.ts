import { mod } from './math'

export const EARTH_RADIUS_KM = 6371.0088

export interface LatLon {
  lat: number
  lon: number
}

/** Longitude in [-180, 180]. In-range values come back untouched (the arithmetic adds float noise). */
export function wrapLongitude(lon: number): number {
  return lon >= -180 && lon <= 180 ? lon : mod(lon + 180, 360) - 180
}

const hemisphere = (v: number, pos: string, neg: string, digits: number) =>
  `${Math.abs(v).toFixed(digits)}° ${v >= 0 ? pos : neg}`

/** "41.900° N", with `digits` decimals. */
export const formatLatitude = (lat: number, digits: number) => hemisphere(lat, 'N', 'S', digits)

/** "12.500° E", with `digits` decimals. */
export const formatLongitude = (lon: number, digits: number) => hemisphere(lon, 'E', 'W', digits)

/** Where on the Earth a latitude lies: the tropics reach 23.4° from the equator. */
export function latitudeBelt(lat: number): string {
  const a = Math.abs(lat)
  if (a <= 23.4) return 'in the tropics'
  if (a < 35) return 'in the subtropics'
  if (a < 60) return 'at mid-latitudes'
  if (a < 80) return 'at high latitudes'
  return 'near the pole'
}

/** 16-point compass direction for a bearing or azimuth in degrees: 93 → "E". */
export function compass(degrees: number): string {
  const dirs = 'N NNE NE ENE E ESE SE SSE S SSW SW WSW W WNW NW NNW'.split(' ')
  return dirs[Math.round(mod(degrees, 360) / 22.5) % 16]
}

/** "41.90,12.50": a point rounded for request keys, so nearby clicks share a request. */
export function coordKey(p: LatLon, digits: number): string {
  return `${p.lat.toFixed(digits)},${p.lon.toFixed(digits)}`
}

/** Great-circle distance in kilometres. */
export function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const rad = Math.PI / 180
  const dLat = (lat2 - lat1) * rad
  const dLon = (lon2 - lon1) * rad
  const a =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(a)))
}

export interface BBox {
  south: number
  west: number
  north: number
  east: number
}

/** Bounding box around a point; west > east when it crosses the antimeridian. */
export function bboxAround(lat: number, lon: number, radiusKm: number): BBox {
  const dLat = radiusKm / 111.32
  const cos = Math.max(0.01, Math.cos((lat * Math.PI) / 180))
  const dLon = Math.min(180, radiusKm / (111.32 * cos))
  return {
    south: Math.max(-90, lat - dLat),
    north: Math.min(90, lat + dLat),
    west: dLon >= 180 ? -180 : wrapLongitude(lon - dLon),
    east: dLon >= 180 ? 180 : wrapLongitude(lon + dLon),
  }
}

/**
 * A bbox from map bounds, whose longitudes run past ±180° when the view
 * crosses the antimeridian (east 190 is −170): wrapped, so west > east marks
 * the crossing, as `tileKeysForBBox` expects.
 */
export function bboxFromBounds(south: number, west: number, north: number, east: number): BBox {
  if (east - west >= 360) return { south, north, west: -180, east: 180 }
  return { south, north, west: wrapLongitude(west), east: wrapLongitude(east) }
}

/** Keys ("latIndex_lonIndex") of the grid tiles of a given size covering a bbox. */
export function tileKeysForBBox(box: BBox, tileDeg: number): string[] {
  const keys: string[] = []
  const latFrom = Math.floor(box.south / tileDeg)
  const latTo = Math.floor(Math.min(89.9999, box.north) / tileDeg)
  const lonRanges: [number, number][] =
    box.west <= box.east
      ? [[box.west, box.east]]
      : [
          [box.west, 180],
          [-180, box.east],
        ]
  for (let la = latFrom; la <= latTo; la++) {
    for (const [w, e] of lonRanges) {
      const lonFrom = Math.floor(w / tileDeg)
      const lonTo = Math.floor(Math.min(179.9999, e) / tileDeg)
      for (let lo = lonFrom; lo <= lonTo; lo++) keys.push(`${la}_${lo}`)
    }
  }
  return [...new Set(keys)]
}
