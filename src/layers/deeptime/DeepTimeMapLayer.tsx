import { useEffect, useMemo } from 'react'
import type { FeatureCollection } from 'geojson'
import { Marker } from 'maplibre-gl'
import { MapLayerStatus } from '../../components/ui'
import { coastlines, snapMa } from '../../data/deepTime'
import { useAppStore } from '../../state/store'
import { useQuery } from '../../lib/useQuery'
import { useSettledValue } from '../../lib/useSettledValue'
import { EMPTY, useGeoJsonLayer } from '../../map/useGeoJsonLayer'
import { baseLayerIds, bottomLayerId, hideBaseLayers } from '../../map/baseLayers'
import { yearToMa } from '../../time/time'
import type { MapLayerProps } from '../types'
import { usePaleoPosition } from './usePaleoPosition'

const OCEAN = '#1d4f7a'
const LAND = '#b9a77a'

/**
 * Replaces the modern base map with reconstructed continents for the
 * slider's time. Only the base style's layers are hidden; app overlays
 * (grid, Wikipedia dots, ocean depth…) stay visible on top.
 */
export function DeepTimeMapLayer({ map, year }: MapLayerProps) {
  // Fetch once the slider rests, not for every step a drag passes through.
  const ma = useSettledValue(snapMa(yearToMa(year)), 400)

  // Hide the modern base map (not app overlays), and restore it on cleanup.
  useEffect(() => {
    const show = hideBaseLayers(map, (l) => l.type !== 'background')
    const ids = baseLayerIds(map)
    const bg = map.getStyle().layers.find((l) => ids.has(l.id) && l.type === 'background')
    const oldBg = bg ? map.getPaintProperty(bg.id, 'background-color') : undefined
    if (bg) map.setPaintProperty(bg.id, 'background-color', OCEAN)
    return () => {
      show()
      if (bg && map.getLayer(bg.id)) map.setPaintProperty(bg.id, 'background-color', oldBg)
    }
  }, [map])

  const coast = useQuery(`coast:${ma}`, () => coastlines(ma))

  // Mark where the selected place's ground was at this time.
  const paleo = usePaleoPosition(
    useAppStore((s) => s.place),
    ma,
  ).data
  useEffect(() => {
    if (!paleo) return
    const marker = new Marker({ color: '#f5b642', scale: 0.8 })
      .setLngLat([paleo.lon, paleo.lat])
      .addTo(map)
    return () => {
      marker.remove()
    }
  }, [map, paleo])
  const geojson = useMemo<FeatureCollection>(() => coast.data ?? EMPTY, [coast.data])

  // Drawn where the base map was (just above its background), so overlays stay on top.
  useGeoJsonLayer(
    map,
    'deeptime',
    geojson,
    [
      { id: 'deeptime-land', type: 'fill', paint: { 'fill-color': LAND, 'fill-opacity': 1 } },
      { id: 'deeptime-coast', type: 'line', paint: { 'line-color': '#6f6040', 'line-width': 0.6 } },
    ],
    bottomLayerId(map),
  )
  return (
    <MapLayerStatus
      query={coast}
      what="the ancient continents"
      loading={`Moving the continents to ${ma} million years ago…`}
    />
  )
}
