import { useMemo } from 'react'
import type { FeatureCollection } from 'geojson'
import { quakesForYear } from '../../data/earth'
import { useQuery } from '../../lib/useQuery'
import { useSettledValue } from '../../lib/useSettledValue'
import { EMPTY, INTERACTIVE_PREFIX, useGeoJsonLayer } from '../../map/useGeoJsonLayer'
import { usePopupOnClick } from '../../map/usePopupOnClick'
import { nowYear } from '../../time/time'
import type { MapLayerProps } from '../types'

const DOTS = `${INTERACTIVE_PREFIX}quakes`

/** Earthquakes: last week's near the present, otherwise the selected year's M6+. */
export function EarthquakesMapLayer({ map, year }: MapLayerProps) {
  // Fetch for the year the slider rests on, not every year a drag passes through.
  const settled = useSettledValue(year)
  const now = nowYear()
  const live = Math.abs(settled - now) < 7 / 365.25
  // Nothing has been recorded in the future, so there is nothing to fetch.
  const key = live ? 'quakes:live' : settled > now ? null : `quakes:${Math.floor(settled)}`
  const { data } = useQuery(key, () => quakesForYear(settled))

  const geojson = useMemo<FeatureCollection>(
    () =>
      data
        ? {
            type: 'FeatureCollection',
            features: data.map((q) => ({
              type: 'Feature',
              geometry: { type: 'Point', coordinates: [q.lon, q.lat] },
              properties: {
                mag: q.mag,
                label: `M${q.mag.toFixed(1)} · ${q.place}`,
                date: new Date(q.time).toISOString().slice(0, 10),
                url: q.url,
              },
            })),
          }
        : EMPTY,
    [data],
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
  return null
}
