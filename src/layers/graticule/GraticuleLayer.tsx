import { useGeoJsonLayer } from '../../map/useGeoJsonLayer'
import type { MapLayerProps } from '../types'
import { graticuleGeoJSON } from './geojson'

const GRID = graticuleGeoJSON()

export function GraticuleLayer({ map }: MapLayerProps) {
  useGeoJsonLayer(map, 'graticule', GRID, [
    {
      id: 'graticule',
      type: 'line',
      paint: { 'line-color': '#9ab', 'line-opacity': 0.45, 'line-width': 0.8 },
    },
  ])
  return null
}
