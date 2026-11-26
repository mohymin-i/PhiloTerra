import { useMemo, useState } from 'react'
import type { FeatureCollection } from 'geojson'
import { colorIndex } from '../../data/borders'
import { useSettledValue } from '../../lib/useSettledValue'
import { EMPTY, LABEL_FONT, useGeoJsonLayer } from '../../map/useGeoJsonLayer'
import type { MapLayerProps } from '../types'
import { useBorders } from './useBorders'

/** Muted tints for polities: a map wash, not data encoding, so 8 hues are reused. */
const TINTS = [
  '#c9a227',
  '#3f8f6b',
  '#b5533c',
  '#4f6fb3',
  '#8d5fa8',
  '#3e9aa8',
  '#a8794a',
  '#7c8f3a',
]

export function BordersMapLayer({ map, year }: MapLayerProps) {
  // Snapshots are several MB: load one when the slider rests, not one per snapshot a drag crosses.
  const { data: loaded } = useBorders(useSettledValue(year))
  // Keep the previous snapshot on the map until the next one arrives, instead of a blank globe.
  const [data, setData] = useState(loaded)
  if (loaded && loaded !== data) setData(loaded)

  const geojson = useMemo<FeatureCollection>(() => {
    if (!data) return EMPTY
    return {
      type: 'FeatureCollection',
      features: data.features
        .filter((f) => f.properties?.NAME)
        .map((f) => ({
          ...f,
          properties: {
            ...f.properties,
            // The map's font has no glyphs outside the Basic Multilingual Plane.
            NAME: f.properties.NAME?.replace(/[\u{10000}-\u{10FFFF}]/gu, ''),
            tint: TINTS[colorIndex(f.properties.NAME)],
          },
        })),
    }
  }, [data])

  useGeoJsonLayer(map, 'borders', geojson, [
    {
      id: 'borders-fill',
      type: 'fill',
      paint: {
        'fill-color': ['get', 'tint'],
        'fill-opacity': 0.28,
      },
    },
    {
      id: 'borders-line',
      type: 'line',
      paint: { 'line-color': '#5a3d1a', 'line-width': 1, 'line-opacity': 0.7 },
    },
    {
      id: 'borders-labels',
      type: 'symbol',
      layout: {
        'text-field': ['get', 'NAME'],
        'text-font': LABEL_FONT,
        'text-size': ['interpolate', ['linear'], ['zoom'], 2, 10, 6, 14],
        'text-max-width': 8,
        'text-optional': true,
      },
      paint: { 'text-color': '#3a2a12', 'text-halo-color': '#fff8e6', 'text-halo-width': 1.4 },
    },
  ])
  return null
}
