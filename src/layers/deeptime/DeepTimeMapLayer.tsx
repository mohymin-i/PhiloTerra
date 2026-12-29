import { useEffect, useRef, useState } from 'react'
import { addProtocol, removeProtocol } from 'maplibre-gl'
import { ago, atlas, snapMa } from '../../data/deepTime'
import { StatusSlot } from '../../components/ui'
import { useAppStore } from '../../state/store'
import { useSettledValue } from '../../lib/useSettledValue'
import { baseLayerIds, hideBaseLayers } from '../../map/baseLayers'
import { tilePng } from '../../map/tilePng'
import type { SwapLayers } from '../../map/swapLayers'
import { placeMarker } from '../../map/placeMarker'
import { DEEP_TIME_DEFAULT_MA, maToYear, yearToMa } from '../../time/time'
import type { MapLayerProps } from '../types'
import { SurfaceKeeper, type SurfaceState } from './surfaceKeeper'
import { DEEP_SEA, PROTOCOL, surfaceLayers, TILE_URL } from './surfaceLayers'
import { MAX_TILE_ZOOM, renderTile } from './tiles'
import { usePaleoPosition } from './usePaleoPosition'

/**
 * Replaces the modern base map with the Earth's surface at the slider's
 * time. Only the base style's layers are hidden; app overlays (grid,
 * Wikipedia dots, ocean depth…) stay visible on top.
 */
export function DeepTimeMapLayer({ map, year }: MapLayerProps) {
  // Draw once the slider rests, not for every step a drag passes through.
  const ma = useSettledValue(snapMa(yearToMa(year)), 400)
  const layers = useRef<SwapLayers | null>(null)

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
    const swap = surfaceLayers(map)
    layers.current = swap
    return () => {
      layers.current = null
      swap.dispose()
      removeProtocol(PROTOCOL)
    }
  }, [map])

  const surface = useSurface(ma)
  const ready = surface.surface?.ma === ma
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

  return <SurfaceStatus state={surface} ma={ma} />
}

/** The surface at `ma`, kept trying through failures (see SurfaceKeeper). */
function useSurface(ma: number): SurfaceState {
  const [state, setState] = useState<SurfaceState>({
    surface: null,
    loading: true,
    failedMa: null,
    failing: false,
    gaveUp: false,
  })
  const keeper = useRef<SurfaceKeeper | null>(null)
  useEffect(() => {
    const k = new SurfaceKeeper({
      load: atlas.surfaceAt,
      onChange: setState,
      goTo: (to) => useAppStore.getState().setYear(maToYear(to)),
      fallbackMa: DEEP_TIME_DEFAULT_MA,
    })
    keeper.current = k
    return () => {
      keeper.current = null
      k.dispose()
    }
  }, [])
  // Runs after the effect above, which makes the keeper on mount.
  useEffect(() => keeper.current?.want(ma), [ma])
  return state
}

function SurfaceStatus({ state, ma }: { state: SurfaceState; ma: number }) {
  if (state.gaveUp) {
    return (
      <div className="map-status panel" role="alert">
        Deep time couldn't load, after several tries. Restart PhiloTerra to try again.{' '}
        <button className="link-button" onClick={() => location.reload()}>
          Restart
        </button>
      </div>
    )
  }
  const text =
    state.failedMa !== null
      ? `Couldn't load the Earth ${ago(state.failedMa)}, so this is ${ago(DEEP_TIME_DEFAULT_MA)}. Trying again…`
      : state.failing
        ? "Couldn't load the ancient Earth. Trying again…"
        : state.loading
          ? `Moving the continents to ${ago(ma)}…`
          : null
  return <StatusSlot>{text && <div className="map-status panel">{text}</div>}</StatusSlot>
}
