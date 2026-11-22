import { useEffect } from 'react'
import type { MapLayerProps } from '../types'

const ID = 'nightlights'
/** NASA GIBS: free, keyless WMTS tiles of the VIIRS Black Marble (public domain). */
const TILES =
  'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level8/{z}/{y}/{x}.png'

/** Earth at night, drawn under the app's own layers. */
export function NightLightsLayer({ map }: MapLayerProps) {
  useEffect(() => {
    map.addSource(ID, {
      type: 'raster',
      tiles: [TILES],
      tileSize: 256,
      maxzoom: 8,
      attribution: 'Night lights: NASA Black Marble (GIBS)',
    })
    // Insert below the first label layer so place names stay readable.
    const firstSymbol = map.getStyle().layers.find((l) => l.type === 'symbol')?.id
    map.addLayer(
      { id: ID, type: 'raster', source: ID, paint: { 'raster-opacity': 0.9 } },
      firstSymbol,
    )
    return () => {
      if (map.getLayer(ID)) map.removeLayer(ID)
      if (map.getSource(ID)) map.removeSource(ID)
    }
  }, [map])
  return null
}
