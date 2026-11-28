import { useRasterLayer } from '../../map/useRasterLayer'
import type { MapLayerProps } from '../types'

/** Earth at night, drawn under the map's labels. */
export function NightLightsLayer({ map }: MapLayerProps) {
  useRasterLayer(map, 'nightlights', {
    // NASA GIBS: free, keyless WMTS tiles of the VIIRS Black Marble (public domain).
    tiles:
      'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level8/{z}/{y}/{x}.png',
    maxzoom: 8,
    attribution: 'Night lights: NASA Black Marble (GIBS)',
    opacity: 0.9,
  })
  return null
}
