import { useEffect, useMemo, useState } from 'react'
import type { FeatureCollection } from 'geojson'
import type { LayerSpecification } from 'maplibre-gl'
import { Marker } from 'maplibre-gl'
import { coastlines, paleoPosition, snapMa } from '../../data/deepTime'
import { useAppStore } from '../../state/store'
import { useQuery } from '../../lib/useQuery'
import { EMPTY, useGeoJsonLayer } from '../../map/useGeoJsonLayer'
import { baseLayerIds, bottomLayerId } from '../../map/baseLayers'
import { yearToMa } from '../../time/time'
import type { MapLayerProps } from '../types'

const OCEAN = '#1d4f7a'
const LAND = '#b9a77a'

/**
 * Replaces the modern base map with reconstructed continents for the
 * slider's time. Only the base style's layers are hidden; app overlays
 * (grid, Wikipedia dots, ocean depth…) stay visible on top.
 */
export function DeepTimeMapLayer({ map, year }: MapLayerProps) {
  const target = snapMa(yearToMa(year))
  // Debounce slider drags: only fetch once the slider rests.
  const [ma, setMa] = useState(target)
  useEffect(() => {
    const t = setTimeout(() => setMa(target), 400)
    return () => clearTimeout(t)
  }, [target])

  // Hide the modern base map (not app overlays), and restore it on cleanup.
  useEffect(() => {
    const ids = baseLayerIds(map)
    const base: LayerSpecification[] = map.getStyle().layers.filter((l) => ids.has(l.id))
    const hidden = base.filter((l) => l.type !== 'background' && l.layout?.visibility !== 'none')
    for (const l of hidden) map.setLayoutProperty(l.id, 'visibility', 'none')
    const bg = base.find((l) => l.type === 'background')
    const oldBg = bg ? map.getPaintProperty(bg.id, 'background-color') : undefined
    if (bg) map.setPaintProperty(bg.id, 'background-color', OCEAN)
    return () => {
      for (const l of hidden)
        if (map.getLayer(l.id)) map.setLayoutProperty(l.id, 'visibility', 'visible')
      if (bg && map.getLayer(bg.id)) map.setPaintProperty(bg.id, 'background-color', oldBg)
    }
  }, [map])

  const { data, loading } = useQuery(`coast:${ma}`, () => coastlines(ma))

  // Mark where the selected place's ground was at this time (same request as the panel).
  const place = useAppStore((s) => s.place)
  const paleoKey = place ? `paleo:${place.lat.toFixed(2)},${place.lon.toFixed(2)}:${ma}` : null
  const paleo = useQuery(paleoKey, () => paleoPosition(place!.lat, place!.lon, ma)).data
  useEffect(() => {
    if (!paleo) return
    const marker = new Marker({ color: '#f5b642', scale: 0.8 })
      .setLngLat([paleo.lon, paleo.lat])
      .addTo(map)
    return () => {
      marker.remove()
    }
  }, [map, paleo])
  const geojson = useMemo<FeatureCollection>(() => data ?? EMPTY, [data])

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
  return loading ? (
    <div className="map-status panel" role="status">
      Moving the continents to {ma} million years ago…
    </div>
  ) : null
}
