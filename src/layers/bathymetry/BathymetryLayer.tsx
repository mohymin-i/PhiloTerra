import { useEffect } from 'react'
import type { MapLayerProps } from '../types'

const ID = 'bathymetry'
/** GEBCO's free WMS (CORS-enabled), requested per web-mercator tile. */
const TILES =
  'https://wms.gebco.net/mapserv?service=WMS&request=GetMap&version=1.3.0&layers=GEBCO_LATEST&styles=&crs=EPSG:3857&bbox={bbox-epsg-3857}&width=256&height=256&format=image/png'

/** Shaded seafloor and terrain relief from the GEBCO global grid. */
export function BathymetryLayer({ map }: MapLayerProps) {
  useEffect(() => {
    map.addSource(ID, {
      type: 'raster',
      tiles: [TILES],
      tileSize: 256,
      maxzoom: 10,
      attribution: 'Bathymetry: GEBCO Compilation Group',
    })
    // Below the first label layer so place names stay readable.
    const firstSymbol = map.getStyle().layers.find((l) => l.type === 'symbol')?.id
    map.addLayer(
      { id: ID, type: 'raster', source: ID, paint: { 'raster-opacity': 0.85 } },
      firstSymbol,
    )
    return () => {
      if (map.getLayer(ID)) map.removeLayer(ID)
      if (map.getSource(ID)) map.removeSource(ID)
    }
  }, [map])
  return null
}
