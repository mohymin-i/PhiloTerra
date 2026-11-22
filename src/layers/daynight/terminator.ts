import type { Feature, Polygon } from 'geojson'

/**
 * Night-side polygon for a given subsolar point. For each meridian the
 * terminator latitude solves tan(lat) = -cos(lon - sunLon) / tan(sunDec);
 * the polygon then runs to the pole that is in darkness.
 */
export function nightPolygon(sunLat: number, sunLon: number, step = 2): Feature<Polygon> {
  const rad = Math.PI / 180
  // Avoid division by zero at the equinoxes.
  const dec = Math.abs(sunLat) < 0.05 ? (sunLat < 0 ? -0.05 : 0.05) : sunLat
  const ring: [number, number][] = []
  for (let lon = -180; lon <= 180; lon += step) {
    const lat = Math.atan(-Math.cos((lon - sunLon) * rad) / Math.tan(dec * rad)) / rad
    ring.push([lon, lat])
  }
  // The night pole is opposite the hemisphere the Sun is over.
  const pole = dec > 0 ? -90 : 90
  ring.push([180, pole], [-180, pole], ring[0])
  return { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [ring] } }
}
