const EARTH_RADIUS_KM = 6371.0088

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
  const wrap = (v: number) => ((((v + 180) % 360) + 360) % 360) - 180
  return {
    south: Math.max(-90, lat - dLat),
    north: Math.min(90, lat + dLat),
    west: dLon >= 180 ? -180 : wrap(lon - dLon),
    east: dLon >= 180 ? 180 : wrap(lon + dLon),
  }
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

export function formatDistance(km: number): string {
  if (km < 1) return `${Math.round(km * 1000)} m`
  return km < 10 ? `${km.toFixed(1)} km` : `${Math.round(km)} km`
}
