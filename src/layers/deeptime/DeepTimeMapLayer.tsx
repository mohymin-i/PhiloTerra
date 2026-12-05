import { useEffect, useRef } from 'react'
import { addProtocol, removeProtocol } from 'maplibre-gl'
import { MapLayerStatus } from '../../components/ui'
import { atlas, snapMa } from '../../data/deepTime'
import { useAppStore } from '../../state/store'
import { useQuery } from '../../lib/useQuery'
import { useSettledValue } from '../../lib/useSettledValue'
import { baseLayerIds, bottomLayerId, hideBaseLayers } from '../../map/baseLayers'
import { placeMarker } from '../../map/placeMarker'
import { yearToMa } from '../../time/time'
import type { MapLayerProps } from '../types'
import { DEEP_SEA, PROTOCOL, SurfaceLayers, TILE_URL } from './surfaceLayers'
import { MAX_TILE_ZOOM, renderTile, tilePng } from './tiles'
import { usePaleoPosition } from './usePaleoPosition'

/**
 * Replaces the modern base map with the Earth's surface at the slider's
 * time. Only the base style's layers are hidden; app overlays (grid,
 * Wikipedia dots, ocean depth…) stay visible on top.
 */
export function DeepTimeMapLayer({ map, year }: MapLayerProps) {
  // Draw once the slider rests, not for every step a drag passes through.
  const ma = useSettledValue(snapMa(yearToMa(year)), 400)
  const layers = useRef<SurfaceLayers | null>(null)

  // Hide the modern base map (not app overlays), and restore it on cleanup.
  useEffect(() => {
    const show = hideBaseLayers(map, (l) => l.type !== 'background')
    const ids = baseLayerIds(map)
    const bg = map.getStyle().layers.find((l) => ids.has(l.id) && l.type === 'background')
    const oldBg = bg ? map.getPaintProperty(bg.id, 'background-color') : undefined
    if (bg) map.setPaintProperty(bg.id, 'background-color', DEEP_SEA)
    // The maps are 1° grids: closer in there's nothing more to see (searches fly in to 10).
    const maxZoom = map.getMaxZoom()
    map.setMaxZoom(MAX_TILE_ZOOM)
    return () => {
      map.setMaxZoom(maxZoom)
      show()
      if (bg && map.getLayer(bg.id)) map.setPaintProperty(bg.id, 'background-color', oldBg)
    }
  }, [map])

  // Tiles are drawn here from the surface of their moment, named in the tile's URL.
  useEffect(() => {
    addProtocol(PROTOCOL, async (request) => {
      const m = TILE_URL.exec(request.url)
      if (!m) throw new Error(`Not a deep-time tile: ${request.url}`)
      const surface = await atlas.surfaceAt(Number(m[1]))
      return { data: await tilePng(renderTile(surface.heights, +m[2], +m[3], +m[4])) }
    })
    const surfaceLayers = new SurfaceLayers(map, () => bottomLayerId(map))
    layers.current = surfaceLayers
    return () => {
      layers.current = null
      surfaceLayers.dispose()
      removeProtocol(PROTOCOL)
    }
  }, [map])

  const surface = useQuery(`deepsurface:${ma}`, () => atlas.surfaceAt(ma))
  const ready = surface.data?.ma === ma
  // Runs after the effect above, which sets up the layers on mount.
  useEffect(() => {
    if (ready) layers.current?.show(ma)
  }, [map, ready, ma])

  // Mark where the selected place's ground was at this time.
  const paleo = usePaleoPosition(
    useAppStore((s) => s.place),
    ma,
  ).data
  useEffect(() => {
    if (paleo?.kind !== 'moved') return
    const marker = placeMarker(0.8).setLngLat([paleo.lon, paleo.lat]).addTo(map)
    return () => {
      marker.remove()
    }
  }, [map, paleo])

  return (
    <MapLayerStatus
      query={surface}
      what="the ancient Earth"
      loading={`Moving the continents to ${ma} million years ago…`}
    />
  )
}
