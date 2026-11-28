import { useMemo } from 'react'
import { MapLayerStatus } from '../../components/ui'
import { isLiveQuakeYear, quakesForYear } from '../../data/earth'
import { useQuery } from '../../lib/useQuery'
import { useSettledValue } from '../../lib/useSettledValue'
import { INTERACTIVE_PREFIX, pointFeatures, useGeoJsonLayer } from '../../map/useGeoJsonLayer'
import { usePopupOnClick } from '../../map/usePopupOnClick'
import { isoDate, nowYear } from '../../time/time'
import type { MapLayerProps } from '../types'

const DOTS = `${INTERACTIVE_PREFIX}quakes`

/** The request for a year: the live feed near now, and none for the future (nothing recorded yet). */
function requestKey(year: number): string | null {
  if (isLiveQuakeYear(year)) return 'quakes:live'
  return year > nowYear() ? null : `quakes:${Math.floor(year)}`
}

/** Earthquakes: last week's near the present, otherwise the selected year's M6+. */
export function EarthquakesMapLayer({ map, year }: MapLayerProps) {
  // Fetch for the year the slider rests on, not every year a drag passes through.
  const settled = useSettledValue(year)
  const query = useQuery(requestKey(settled), () => quakesForYear(settled))

  const geojson = useMemo(
    () =>
      pointFeatures(query.data, (q) => ({
        mag: q.mag,
        label: q.place ? `M${q.mag.toFixed(1)} · ${q.place}` : `M${q.mag.toFixed(1)}`,
        date: isoDate(new Date(q.time)),
        url: q.url,
      })),
    [query.data],
  )

  useGeoJsonLayer(map, 'quakes', geojson, [
    {
      id: DOTS,
      type: 'circle',
      paint: {
        // Area grows with magnitude; one sequential hue, darker = stronger.
        'circle-radius': [
          'interpolate',
          ['exponential', 1.6],
          ['get', 'mag'],
          2.5,
          2.5,
          6,
          7,
          9,
          22,
        ],
        'circle-color': [
          'interpolate',
          ['linear'],
          ['get', 'mag'],
          2.5,
          '#f2b179',
          6,
          '#d9582b',
          8,
          '#8f2a0e',
        ],
        'circle-opacity': 0.75,
        'circle-stroke-color': '#fff',
        'circle-stroke-width': 0.8,
      },
    },
  ])

  usePopupOnClick(map, DOTS, (p) => ({
    title: String(p.label),
    detail: String(p.date),
    url: String(p.url),
  }))
  return <MapLayerStatus query={query} what="earthquakes" />
}
