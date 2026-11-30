import type { Feature, LineString, Polygon } from 'geojson'

/**
 * The terminator, west to east: for each meridian its latitude solves
 * tan(lat) = -cos(lon - sunLon) / tan(sunDec).
 */
function terminatorPoints(sunLat: number, sunLon: number, step: number): [number, number][] {
  const rad = Math.PI / 180
  // Avoid division by zero at the equinoxes.
  const dec = Math.abs(sunLat) < 0.05 ? (sunLat < 0 ? -0.05 : 0.05) : sunLat
  const points: [number, number][] = []
  for (let lon = -180; lon <= 180; lon += step) {
    points.push([lon, Math.atan(-Math.cos((lon - sunLon) * rad) / Math.tan(dec * rad)) / rad])
  }
  return points
}

/** Night-side polygon for a given subsolar point: the terminator, closed via the dark pole. */
export function nightPolygon(sunLat: number, sunLon: number, step = 2): Feature<Polygon> {
  const ring = terminatorPoints(sunLat, sunLon, step)
  // The night pole is opposite the hemisphere the Sun is over (see the equinox nudge above).
  const pole = sunLat >= 0 ? -90 : 90
  ring.push([180, pole], [-180, pole], ring[0])
  return { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [ring] } }
}

/**
 * The terminator alone, for drawing the day/night line. The polygon's outline
 * would also run up the ±180° meridian and along the edge of the map at the
 * dark pole, which are only where the polygon closes.
 */
export function terminatorLine(sunLat: number, sunLon: number, step = 2): Feature<LineString> {
  return {
    type: 'Feature',
    properties: {},
    geometry: { type: 'LineString', coordinates: terminatorPoints(sunLat, sunLon, step) },
  }
}
