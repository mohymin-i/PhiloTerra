import { useEffect } from 'react'
import type { MapLayerProps } from '../types'
import { graticuleGeoJSON, SOURCE } from './geojson'

export function GraticuleLayer({ map }: MapLayerProps) {
  useEffect(() => {
    map.addSource(SOURCE, { type: 'geojson', data: graticuleGeoJSON() })
    map.addLayer({
      id: SOURCE,
      type: 'line',
      source: SOURCE,
      paint: { 'line-color': '#9ab', 'line-opacity': 0.45, 'line-width': 0.8 },
    })
    return () => {
      if (map.getLayer(SOURCE)) map.removeLayer(SOURCE)
      if (map.getSource(SOURCE)) map.removeSource(SOURCE)
    }
  }, [map])
  return null
}
