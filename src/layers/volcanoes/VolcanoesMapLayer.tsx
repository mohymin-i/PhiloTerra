import { useMemo } from 'react'
import type { FeatureCollection } from 'geojson'
import { loadVolcanoes } from '../../data/earth'
import { useQuery } from '../../lib/useQuery'
import { EMPTY, INTERACTIVE_PREFIX, useGeoJsonLayer } from '../../map/useGeoJsonLayer'
import { usePopupOnClick } from '../../map/usePopupOnClick'
import { formatCalendarYear } from '../../time/time'
import type { MapLayerProps } from '../types'

const DOTS = `${INTERACTIVE_PREFIX}volcanoes`

/**
 * Holocene volcanoes. Those that had already erupted by the slider's year
 * since 1500 are highlighted; the rest are muted.
 */
export function VolcanoesMapLayer({ map, year }: MapLayerProps) {
  const { data } = useQuery('volcanoes', loadVolcanoes)
  const geojson = useMemo<FeatureCollection>(
    () =>
      data
        ? {
            type: 'FeatureCollection',
            features: data.map((v) => ({
              type: 'Feature',
              geometry: { type: 'Point', coordinates: [v.lon, v.lat] },
              properties: {
                name: v.name,
                active: v.lastEruption !== null && v.lastEruption >= 1500 && v.lastEruption <= year,
                detail: `${v.type}, ${v.country} · last eruption ${
                  v.lastEruption === null ? 'unknown' : formatCalendarYear(v.lastEruption)
                }`,
              },
            })),
          }
        : EMPTY,
    [data, year],
  )

  useGeoJsonLayer(map, 'volcanoes', geojson, [
    {
      id: DOTS,
      type: 'circle',
      paint: {
        'circle-radius': ['case', ['get', 'active'], 5, 3.5],
        'circle-color': ['case', ['get', 'active'], '#c2361f', '#8a7f74'],
        'circle-stroke-color': '#fff',
        'circle-stroke-width': 1,
      },
    },
  ])

  usePopupOnClick(map, DOTS, (p) => ({ title: String(p.name), detail: String(p.detail) }))
  return null
}
