import { useMemo } from 'react'
import type { FeatureCollection } from 'geojson'
import { astroTimeForYear, subsolarPoint } from '../../sky/astro'
import { EMPTY, useGeoJsonLayer } from '../../map/useGeoJsonLayer'
import type { MapLayerProps } from '../types'
import { nightPolygon, terminatorLine } from './terminator'

/** Shades the night side of the globe for the slider's moment. */
export function DayNightLayer({ map, year }: MapLayerProps) {
  const data = useMemo<FeatureCollection>(() => {
    const t = astroTimeForYear(year)
    if (!t) return EMPTY
    const s = subsolarPoint(t)
    return {
      type: 'FeatureCollection',
      features: [nightPolygon(s.lat, s.lon), terminatorLine(s.lat, s.lon)],
    }
  }, [year])

  useGeoJsonLayer(map, 'daynight', data, [
    {
      id: 'daynight-fill',
      type: 'fill',
      filter: ['==', ['geometry-type'], 'Polygon'],
      paint: { 'fill-color': '#04081a', 'fill-opacity': 0.35 },
    },
    {
      // Only the terminator: the polygon's outline also runs along ±180° to the pole.
      id: 'daynight-line',
      type: 'line',
      filter: ['==', ['geometry-type'], 'LineString'],
      paint: { 'line-color': '#f5b642', 'line-opacity': 0.5, 'line-width': 1 },
    },
  ])
  return null
}
