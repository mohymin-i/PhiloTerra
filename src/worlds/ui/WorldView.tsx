import { useEffect, useRef, useState } from 'react'
import {
  addProtocol,
  Map as MlMap,
  NavigationControl,
  removeProtocol,
  type ExpressionSpecification,
  type StyleSpecification,
} from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import '../../map/maplibreWorker'
import { Toggle } from '../../components/ui'
import { shareUrl } from '../../explore/bookmarks'
import { share } from '../../lib/share'
import { useQuery } from '../../lib/useQuery'
import { placeMarker } from '../../map/placeMarker'
import { useAppStore } from '../../state/store'
import { writeUrlState } from '../../state/url'
import { WorldClient } from '../client'
import type { WorldParams } from '../params'
import { useWorldStore } from '../store'
import { TILE_SIZE, type TileKind } from '../tiles'
import { encodeWorld } from '../url'
import { WorldPanel } from './WorldPanel'

type Mode = 'elevation' | 'plates'

const PROTOCOL = 'ptworld'
const TILE_URL = /^ptworld:\/\/([^/]+)\/(dem|plates)\/(\d+)\/(\d+)\/(\d+)$/

// The world map's own colours, like the Earth map's style: space around the
// globe, open sea while tiles load, and a height ramp from deep sea to snow.
const SPACE = '#05070d'
const STYLE: StyleSpecification = {
  version: 8,
  sources: {},
  layers: [{ id: 'world-sea', type: 'background', paint: { 'background-color': '#1f5d94' } }],
}
const RELIEF: ExpressionSpecification = [
  'interpolate',
  ['linear'],
  ['elevation'],
  -8000,
  '#08172e',
  -5000,
  '#0f3460',
  -2500,
  '#1f5d94',
  -200,
  '#4a90c8',
  0,
  '#86c1e6',
  1,
  '#5b8c4a',
  400,
  '#86a35a',
  1200,
  '#c4b47e',
  2500,
  '#9c7c56',
  4000,
  '#8b8079',
  5500,
  '#eceef2',
]

const LEGENDS: Record<Mode, string> = {
  elevation:
    'Height comes from the crust: thick continental crust floats high, and ocean floor sinks as it ages. Tap anywhere to see why.',
  plates:
    'Each colour is a plate, lighter where it carries a continent. Tap a spot to see where its plate is heading.',
}

/**
 * The zoom at which the whole globe fills most of the view: MapLibre draws
 * it about 143 × 2^zoom pixels across (measured).
 */
function fittingZoom(width: number, height: number): number {
  const across = 0.84 * Math.min(width, height)
  return Math.max(0.5, Math.min(3, Math.log2(across / 143)))
}

/** The world's sources and layers for a build and map mode; returns a function removing them. */
function addWorldLayers(map: MlMap, key: string, mode: Mode): () => void {
  const tiles = (kind: TileKind) => [`${PROTOCOL}://${key}/${kind}/{z}/{x}/{y}`]
  const sources = ['world-dem']
  const layers: string[] = []
  map.addSource('world-dem', {
    type: 'raster-dem',
    tiles: tiles('dem'),
    tileSize: TILE_SIZE,
    encoding: 'terrarium',
    maxzoom: 11,
  })
  if (mode === 'elevation') {
    map.addLayer({
      id: 'world-relief',
      type: 'color-relief',
      source: 'world-dem',
      paint: { 'color-relief-color': RELIEF },
    })
    layers.push('world-relief')
  } else {
    map.addSource('world-plates', {
      type: 'raster',
      tiles: tiles('plates'),
      tileSize: TILE_SIZE,
      maxzoom: 7,
    })
    sources.push('world-plates')
    map.addLayer({ id: 'world-plates', type: 'raster', source: 'world-plates' })
    layers.push('world-plates')
  }
  map.addLayer({
    id: 'world-shade',
    type: 'hillshade',
    source: 'world-dem',
    paint: {
      'hillshade-exaggeration': 0.45,
      'hillshade-shadow-color': 'rgba(0, 0, 0, 0.55)',
      'hillshade-highlight-color': 'rgba(255, 255, 255, 0.18)',
    },
  })
  layers.push('world-shade')
  return () => {
    for (const id of layers) if (map.getLayer(id)) map.removeLayer(id)
    for (const id of sources) if (map.getSource(id)) map.removeSource(id)
  }
}

function OpenWorld({ params }: { params: WorldParams }) {
  const { close, openNew } = useWorldStore.getState()
  const [client] = useState(() => new WorldClient())
  useEffect(() => () => client.dispose(), [client])

  const built = useQuery(`world:${encodeWorld(params)}`, () => client.build(params))
  const key = built.data?.key ?? null
  const keyRef = useRef(key)
  useEffect(() => {
    keyRef.current = key
  }, [key])

  const [mode, setMode] = useState<Mode>('elevation')
  const [picked, setPicked] = useState<{ key: string; lat: number; lon: number } | null>(null)
  const shown = picked && picked.key === key ? picked : null
  const [note, setNote] = useState('')
  const container = useRef<HTMLDivElement>(null)
  const [map, setMap] = useState<MlMap | null>(null)

  // Tiles are drawn by the worker and reach MapLibre through a custom protocol.
  useEffect(() => {
    addProtocol(PROTOCOL, async (request, abort) => {
      const m = TILE_URL.exec(request.url)
      if (!m) throw new Error(`Not a world tile: ${request.url}`)
      const data = await client.tile(m[1], m[2] as TileKind, +m[3], +m[4], +m[5])
      if (abort.signal.aborted) throw new DOMException('Tile no longer needed', 'AbortError')
      return { data }
    })
    return () => removeProtocol(PROTOCOL)
  }, [client])

  useEffect(() => {
    const el = container.current!
    const m = new MlMap({
      container: el,
      style: STYLE,
      center: [0, 15],
      zoom: fittingZoom(el.clientWidth, el.clientHeight),
      attributionControl: false,
    })
    m.getContainer().style.background = SPACE
    const corner = window.matchMedia('(max-width: 700px)').matches ? 'top-right' : 'bottom-right'
    m.addControl(
      new NavigationControl({ showZoom: !window.matchMedia('(pointer: coarse)').matches }),
      corner,
    )
    m.on('style.load', () => {
      m.setProjection({ type: 'globe' })
      setMap(m)
    })
    m.on('click', (e) => {
      const { lat, lng } = e.lngLat.wrap()
      if (keyRef.current) setPicked({ key: keyRef.current, lat, lon: lng })
    })
    return () => {
      setMap(null)
      m.remove()
    }
  }, [])

  useEffect(() => {
    if (!map || !key) return
    return addWorldLayers(map, key, mode)
  }, [map, key, mode])

  useEffect(() => {
    if (!map || !shown) return
    const marker = placeMarker().setLngLat([shown.lon, shown.lat]).addTo(map)
    return () => {
      marker.remove()
    }
  }, [map, shown])

  const probed = useQuery(shown ? `probe:${shown.key}:${shown.lat},${shown.lon}` : null, () =>
    client.probe(shown!.key, shown!.lat, shown!.lon),
  )

  async function shareWorld() {
    const hash = writeUrlState(useAppStore.getState()) + `&w=${encodeWorld(params)}`
    setNote(await share(`${params.seed}, an invented world`, shareUrl(hash)))
  }

  return (
    <div className="world-view" role="dialog" aria-label={`${params.seed}, an invented world`}>
      <header className="world-bar panel">
        <h2>{params.seed}</h2>
        <Toggle
          label="Map"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'elevation', label: 'Elevation' },
            { value: 'plates', label: 'Plates' },
          ]}
        />
        <button onClick={openNew}>New world</button>
        <button onClick={shareWorld}>Share</button>
        <button className="world-close" onClick={close}>
          Back to Earth
        </button>
        {note && (
          <p className="world-note muted small" role="status">
            {note}
          </p>
        )}
      </header>
      <div className="world-map">
        <div ref={container} className="map-canvas" />
        {built.loading && (
          <p className="world-message panel" role="status">
            Building {params.seed}…
          </p>
        )}
        {built.error !== undefined && (
          <div className="world-message panel" role="alert">
            <p>
              Couldn't build this world
              {built.error instanceof Error ? `: ${built.error.message}` : ''}.
            </p>
            <button onClick={built.retry}>Try again</button>
          </div>
        )}
        {built.data && <p className="world-legend panel small">{LEGENDS[mode]}</p>}
        {shown && (
          <WorldPanel
            lat={shown.lat}
            lon={shown.lon}
            query={probed}
            onClose={() => setPicked(null)}
          />
        )}
      </div>
    </div>
  )
}

/** A link to a world that couldn't be read: say so, and offer a new one. */
function InvalidLink({ reason }: { reason: string }) {
  const { close, openNew } = useWorldStore.getState()
  return (
    <div className="world-view" role="dialog" aria-label="Invented world">
      <div className="world-message panel" role="alert">
        <p>This world link isn't valid ({reason}).</p>
        <button onClick={openNew}>Make a new world</button>{' '}
        <button onClick={close}>Back to Earth</button>
      </div>
    </div>
  )
}

/** Full-screen view of an invented world, over the Earth app. */
export function WorldView() {
  const world = useWorldStore((s) => s.world)
  if (world.status === 'invalid') return <InvalidLink reason={world.reason} />
  if (world.status === 'open') return <OpenWorld params={world.params} />
  return null
}
