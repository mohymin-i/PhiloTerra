import { useRasterLayer } from '../../map/useRasterLayer'
import type { MapLayerProps } from '../types'

/** Shaded seafloor and terrain relief from the GEBCO global grid. */
export function BathymetryLayer({ map }: MapLayerProps) {
  useRasterLayer(map, 'bathymetry', {
    // GEBCO's free WMS (CORS-enabled), requested per web-mercator tile.
    tiles:
      'https://wms.gebco.net/mapserv?service=WMS&request=GetMap&version=1.3.0&layers=GEBCO_LATEST&styles=&crs=EPSG:3857&bbox={bbox-epsg-3857}&width=256&height=256&format=image/png',
    maxzoom: 10,
    attribution: 'Bathymetry: GEBCO Compilation Group',
    opacity: 0.85,
  })
  return null
}
