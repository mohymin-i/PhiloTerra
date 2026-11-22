import { useEffect, useMemo } from 'react'
import type { ExpressionSpecification } from 'maplibre-gl'
import type { FeatureCollection } from 'geojson'
import { loadVolcanoes } from '../../data/earth'
import { useQuery } from '../../lib/useQuery'
import { EMPTY, INTERACTIVE_PREFIX, useGeoJsonLayer } from '../../map/useGeoJsonLayer'
import { usePopupOnClick } from '../../map/usePopupOnClick'
import { formatCalendarYear } from '../../time/time'
import type { MapLayerProps } from '../types'

const DOTS = `${INTERACTIVE_PREFIX}volcanoes`

/** Erupted since 1500 and by the given year. */
function activeBy(year: number): ExpressionSpecification {
  return ['all', ['>=', ['get', 'last'], 1500], ['<=', ['get', 'last'], year]]
}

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
                // Unknown eruption dates sort before everything.
                last: v.lastEruption ?? -1e9,
                detail: `${v.type}, ${v.country} · last eruption ${
                  v.lastEruption === null ? 'unknown' : formatCalendarYear(v.lastEruption)
                }`,
              },
            })),
          }
        : EMPTY,
    // The data doesn't depend on the year: highlighting is a paint expression.
    [data],
  )

  useGeoJsonLayer(map, 'volcanoes', geojson, [
    {
      id: DOTS,
      type: 'circle',
      paint: {
        'circle-radius': ['case', activeBy(year), 5, 3.5],
        'circle-color': ['case', activeBy(year), '#c2361f', '#8a7f74'],
        'circle-stroke-color': '#fff',
        'circle-stroke-width': 1,
      },
    },
  ])

  // Re-colour for the slider year without re-uploading the data to the map.
  useEffect(() => {
    if (!map.getLayer(DOTS)) return
    map.setPaintProperty(DOTS, 'circle-radius', ['case', activeBy(year), 5, 3.5])
    map.setPaintProperty(DOTS, 'circle-color', ['case', activeBy(year), '#c2361f', '#8a7f74'])
  }, [map, year])

  usePopupOnClick(map, DOTS, (p) => ({ title: String(p.name), detail: String(p.detail) }))
  return null
}
