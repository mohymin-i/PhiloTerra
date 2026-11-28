import { useMemo } from 'react'
import { MapLayerStatus } from '../../components/ui'
import { loadAurora } from '../../sky/aurora'
import { useQuery } from '../../lib/useQuery'
import { pointFeatures, useGeoJsonLayer } from '../../map/useGeoJsonLayer'
import type { MapLayerProps } from '../types'

/** The current auroral oval as a heatmap. */
export function AuroraMapLayer({ map }: MapLayerProps) {
  const query = useQuery('aurora', loadAurora)
  const geojson = useMemo(() => {
    const cells = query.data?.points
      .filter(([, , p]) => p >= 3)
      .map(([lon, lat, p]) => ({ lon, lat, p }))
    return pointFeatures(cells, ({ p }) => ({ p }))
  }, [query.data])

  useGeoJsonLayer(map, 'aurora', geojson, [
    {
      id: 'aurora-heat',
      type: 'heatmap',
      paint: {
        'heatmap-weight': ['interpolate', ['linear'], ['get', 'p'], 0, 0, 60, 1],
        'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 0, 6, 4, 30],
        'heatmap-intensity': 0.8,
        'heatmap-opacity': 0.75,
        'heatmap-color': [
          'interpolate',
          ['linear'],
          ['heatmap-density'],
          0,
          'rgba(0,0,0,0)',
          0.2,
          'rgba(60,220,120,0.5)',
          0.6,
          'rgba(80,255,140,0.8)',
          1,
          'rgba(230,90,255,0.9)',
        ],
      },
    },
  ])
  return <MapLayerStatus query={query} what="the aurora forecast" />
}
