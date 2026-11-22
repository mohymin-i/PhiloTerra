import { useEffect, useMemo } from 'react'
import { Popup, type MapLayerMouseEvent } from 'maplibre-gl'
import type { FeatureCollection } from 'geojson'
import { useAppStore } from '../../state/store'
import { EMPTY, INTERACTIVE_PREFIX, LABEL_FONT, useGeoJsonLayer } from '../../map/useGeoJsonLayer'
import type { MapLayerProps } from '../types'
import { useNearbyArticles } from './useNearbyArticles'

const SOURCE = 'wikipedia'
const DOTS = `${INTERACTIVE_PREFIX}wikipedia`

/** Dots for the Wikipedia articles near the selected place. */
export function WikipediaMapLayer({ map }: MapLayerProps) {
  const place = useAppStore((s) => s.place)
  const { data } = useNearbyArticles(place)

  const geojson = useMemo<FeatureCollection>(
    () =>
      data
        ? {
            type: 'FeatureCollection',
            features: data.map((a) => ({
              type: 'Feature',
              geometry: { type: 'Point', coordinates: [a.lon, a.lat] },
              properties: { title: a.title, url: a.url },
            })),
          }
        : EMPTY,
    [data],
  )

  useGeoJsonLayer(map, SOURCE, geojson, [
    {
      id: DOTS,
      type: 'circle',
      paint: {
        'circle-radius': 5,
        'circle-color': '#4c8dff',
        'circle-stroke-color': '#fff',
        'circle-stroke-width': 1.5,
      },
    },
    {
      id: `${SOURCE}-labels`,
      type: 'symbol',
      minzoom: 12,
      layout: {
        'text-field': ['get', 'title'],
        'text-font': LABEL_FONT,
        'text-size': 11,
        'text-offset': [0, 1.1],
        'text-anchor': 'top',
        'text-optional': true,
      },
      paint: { 'text-color': '#1b3a73', 'text-halo-color': '#fff', 'text-halo-width': 1.2 },
    },
  ])

  useEffect(() => {
    const onClick = (e: MapLayerMouseEvent) => {
      const f = e.features?.[0]
      if (!f || f.geometry.type !== 'Point') return
      const a = document.createElement('a')
      a.href = String(f.properties.url)
      a.target = '_blank'
      a.rel = 'noopener noreferrer'
      a.textContent = String(f.properties.title)
      new Popup({ offset: 8 })
        .setLngLat(f.geometry.coordinates as [number, number])
        .setDOMContent(a)
        .addTo(map)
    }
    map.on('click', DOTS, onClick)
    return () => {
      map.off('click', DOTS, onClick)
    }
  }, [map])

  return null
}
