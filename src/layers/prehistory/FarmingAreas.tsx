import { useEffect } from 'react'
import type { ExpressionSpecification } from 'maplibre-gl'
import { MapLayerStatus } from '../../components/ui'
import { FARMING_COLOR, FARMING_FROM, loadFarming } from '../../data/farming'
import { useQuery } from '../../lib/useQuery'
import { useAreaSlot } from '../../map/useAreaSlot'
import { EMPTY, useGeoJsonLayer } from '../../map/useGeoJsonLayer'
import type { MapLayerProps } from '../types'

const FILL = 'prehistory-farming'
const LAYERS = [FILL]

/** Full once farming had reached all of an area, faint while it was still spreading across it. */
const strength = (year: number): ExpressionSpecification => [
  'case',
  ['<=', ['get', 'to'], year],
  0.4,
  ['<=', ['get', 'from'], year],
  0.2,
  0,
]

/** Where farming had reached in western Eurasia, under the base map's water, which trims it to the coast. */
export function FarmingAreas({ map, year }: MapLayerProps) {
  const farming = useQuery(year >= FARMING_FROM ? 'prehistory:farming' : null, loadFarming)
  const slot = useAreaSlot(map, LAYERS)
  useGeoJsonLayer(
    map,
    FILL,
    farming.data ?? EMPTY,
    [
      {
        id: FILL,
        type: 'fill',
        paint: {
          'fill-color': FARMING_COLOR,
          'fill-opacity': strength(year),
          'fill-antialias': false,
        },
      },
    ],
    slot,
  )
  useEffect(() => {
    if (map.getLayer(FILL)) map.moveLayer(FILL, slot)
  }, [map, slot])
  useEffect(() => {
    if (map.getLayer(FILL)) map.setPaintProperty(FILL, 'fill-opacity', strength(year))
  }, [map, year])
  return <MapLayerStatus query={farming} what="the spread of farming" />
}
