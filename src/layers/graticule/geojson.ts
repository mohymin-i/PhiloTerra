import type { GeoJSONSourceSpecification } from 'maplibre-gl'

export const SOURCE = 'graticule'
const STEP = 15
const DENSIFY = 2

/** Latitude/longitude grid lines, densified so they curve on the globe. */
export function graticuleGeoJSON(): GeoJSONSourceSpecification['data'] {
  const lines: number[][][] = []
  for (let lon = -180; lon < 180; lon += STEP) {
    const line: number[][] = []
    for (let lat = -90; lat <= 90; lat += DENSIFY) line.push([lon, lat])
    lines.push(line)
  }
  for (let lat = -90 + STEP; lat < 90; lat += STEP) {
    const line: number[][] = []
    for (let lon = -180; lon <= 180; lon += DENSIFY) line.push([lon, lat])
    lines.push(line)
  }
  return {
    type: 'Feature',
    properties: {},
    geometry: { type: 'MultiLineString', coordinates: lines },
  }
}
