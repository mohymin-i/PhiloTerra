import { useEffect, useMemo } from 'react'
import type { ExpressionSpecification } from 'maplibre-gl'
import { MapLayerStatus } from '../../components/ui'
import { loadVolcanoes, type Volcano } from '../../data/earth'
import { useQuery } from '../../lib/useQuery'
import { INTERACTIVE_PREFIX, pointFeatures, useGeoJsonLayer } from '../../map/useGeoJsonLayer'
import { usePopupOnClick } from '../../map/usePopupOnClick'
import { formatCalendarYear } from '../../time/time'
import type { MapLayerProps } from '../types'

const DOTS = `${INTERACTIVE_PREFIX}volcanoes`

/** Erupted since 1500 and by the given year (unknown dates never match). */
function activeBy(year: number): ExpressionSpecification {
  return ['all', ['has', 'last'], ['>=', ['get', 'last'], 1500], ['<=', ['get', 'last'], year]]
}

const radius = (year: number): ExpressionSpecification => ['case', activeBy(year), 5, 3.5]
const color = (year: number): ExpressionSpecification => [
  'case',
  activeBy(year),
  '#c2361f',
  '#8a7f74',
]

/** "Stratovolcano, Italy · last eruption 1944" */
function describe(v: Volcano): string {
  const last = v.lastEruption === null ? 'unknown' : formatCalendarYear(v.lastEruption)
  return `${[v.type, v.country].filter(Boolean).join(', ')} · last eruption ${last}`
}

/**
 * Holocene volcanoes. Those that had already erupted by the slider's year
 * since 1500 are highlighted; the rest are muted.
 */
export function VolcanoesMapLayer({ map, year }: MapLayerProps) {
  const query = useQuery('volcanoes', loadVolcanoes)
  // The data doesn't depend on the year: highlighting is a paint expression.
  const geojson = useMemo(
    () =>
      pointFeatures(query.data, (v) => ({
        name: v.name,
        // Left out when unknown, so `activeBy` never matches it.
        ...(v.lastEruption !== null && { last: v.lastEruption }),
        detail: describe(v),
      })),
    [query.data],
  )

  useGeoJsonLayer(map, 'volcanoes', geojson, [
    {
      id: DOTS,
      type: 'circle',
      paint: {
        'circle-radius': radius(year),
        'circle-color': color(year),
        'circle-stroke-color': '#fff',
        'circle-stroke-width': 1,
      },
    },
  ])

  // Re-colour for the slider year without re-uploading the data to the map.
  useEffect(() => {
    if (!map.getLayer(DOTS)) return
    map.setPaintProperty(DOTS, 'circle-radius', radius(year))
    map.setPaintProperty(DOTS, 'circle-color', color(year))
  }, [map, year])

  usePopupOnClick(map, DOTS, (p) => ({ title: String(p.name), detail: String(p.detail) }))
  return <MapLayerStatus query={query} what="volcanoes" />
}
