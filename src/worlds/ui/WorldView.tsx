import { useEffect, useRef, useState } from 'react'
import {
  addProtocol,
  Map as MlMap,
  NavigationControl,
  removeProtocol,
  type StyleSpecification,
} from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import '../../map/maplibreWorker'
import { Toggle } from '../../components/ui'
import { shareUrl } from '../../explore/bookmarks'
import { share } from '../../lib/share'
import { useLastDefined } from '../../lib/useLastDefined'
import { useQuery } from '../../lib/useQuery'
import { useSettledValue } from '../../lib/useSettledValue'
import { useThrottledValue } from '../../lib/useThrottledValue'
import { placeMarker } from '../../map/placeMarker'
import { useAppStore } from '../../state/store'
import { writeUrlState } from '../../state/url'
import { WorldClient } from '../client'
import { geologyKey, type WorldParams } from '../params'
import { useWorldStore } from '../store'
import type { TileKind } from '../tiles'
import { encodeWorld } from '../url'
import { HowItWorks } from './HowItWorks'
import {
  addOverlays,
  BOUNDARY_COLORS,
  FIRST_OVERLAY,
  setOverlayData,
  showOverlays,
  type Overlay,
} from './overlays'
import { WorldControls } from './WorldControls'
import { WorldPanel } from './WorldPanel'
import { PROTOCOL, WorldLayers, type Mode } from './worldLayers'
import { WorldTimeSlider } from './WorldTimeSlider'

const TILE_URL = /^ptworld:\/\/([^/]+)\/(\d+)\/(dem|plates|age)\/(\d+)\/(\d+)\/(\d+)$/
/**
 * While the history is worked out, the view moves to the newest frame at most
 * this often: each move redraws every tile in view, in the same worker.
 */
const FOLLOW_MS = 1500
/** How long Play shows each frame (10 million years). */
const PLAY_MS = 700

// The world map's own colours, like the Earth map's style: space around the
// globe, and open sea while tiles load (the height ramp is in worldLayers.ts).
const SPACE = '#05070d'
const STYLE: StyleSpecification = {
  version: 8,
  sources: {},
  layers: [{ id: 'world-sea', type: 'background', paint: { 'background-color': '#1f5d94' } }],
}
const LEGENDS: Record<Mode, string> = {
  elevation:
    'Height comes from the crust: thick continental crust floats high, and ocean floor sinks as it ages. Tap anywhere to see why.',
  plates:
    'Each colour is a plate, lighter where it carries a continent. Press Play to watch them drift; tap a spot to see where its plate is heading.',
  age: 'Ocean floor by age: palest at the ridges where it forms, darkest where it is oldest (200 million years and more). Continents in grey.',
}

/**
 * The zoom at which the whole globe fills most of the view: MapLibre draws
 * it about 143 × 2^zoom pixels across (measured).
 */
function fittingZoom(width: number, height: number): number {
  const across = 0.84 * Math.min(width, height)
  return Math.max(0.5, Math.min(3, Math.log2(across / 143)))
}

function OpenWorld({ params }: { params: WorldParams }) {
  const { close, openNew, open } = useWorldStore.getState()
  const [client] = useState(() => new WorldClient())
  useEffect(() => () => client.dispose(), [client])

  // Rebuilt only when the geology changes, once a slider has rested.
  const settled = useSettledValue(params, 500)
  const built = useQuery(`world:${geologyKey(settled)}`, () => client.build(settled))
  const summary = built.data
  const key = summary?.key ?? null
  const keyRef = useRef(key)
  useEffect(() => {
    keyRef.current = key
  }, [key])

  // Frames of the history worked out so far, reported by the worker.
  const [progress, setProgress] = useState<{ key: string; frames: number } | null>(null)
  useEffect(() => client.onProgress((k, frames) => setProgress({ key: k, frames })), [client])
  const total = summary?.totalFrames ?? 1
  const ready = summary ? Math.max(summary.frames, progress?.key === key ? progress.frames : 0) : 0

  // The frame shown: the one picked on the slider, or else the newest one.
  const [picked, setPicked] = useState<{ key: string; frame: number } | null>(null)
  const followed = useThrottledValue(Math.max(0, ready - 1), FOLLOW_MS)
  const frame = picked && picked.key === key ? picked.frame : Math.min(followed, ready - 1)
  const ma = summary ? (total - 1 - frame) * summary.frameMyr : 0

  // The frame whose tiles have all loaded (see worldLayers.ts).
  const [onShow, setOnShow] = useState<number | null>(null)
  const [playRequested, setPlaying] = useState(false)
  // Play stops by itself at the end of the history.
  const playing = playRequested && !(ready >= total && frame >= total - 1)
  useEffect(() => {
    // Wait for this frame to be on show, and at the newest frame worked out
    // so far, for the next one.
    if (!playing || !key || frame >= ready - 1 || onShow !== frame) return
    const t = setTimeout(() => setPicked({ key, frame: frame + 1 }), PLAY_MS)
    return () => clearTimeout(t)
  }, [playing, key, frame, ready, onShow])

  const [mode, setMode] = useState<Mode>('elevation')
  const [spot, setSpot] = useState<{ key: string; lat: number; lon: number } | null>(null)
  const shown = spot && spot.key === key ? spot : null
  const [note, setNote] = useState('')
  const [side, setSide] = useState<'planet' | 'about' | null>(null)
  const toggleSide = (which: 'planet' | 'about') => setSide(side === which ? null : which)
  const [overlays, setOverlays] = useState<Record<Overlay, boolean>>({
    boundaries: true,
    motion: false,
    hotspots: true,
  })
  const container = useRef<HTMLDivElement>(null)
  const [map, setMap] = useState<MlMap | null>(null)
  const [layers, setLayers] = useState<WorldLayers | null>(null)

  // Tiles are drawn by the worker and reach MapLibre through a custom protocol.
  useEffect(() => {
    addProtocol(PROTOCOL, async (request, abort) => {
      const m = TILE_URL.exec(request.url)
      if (!m) throw new Error(`Not a world tile: ${request.url}`)
      const data = await client.tile(m[1], +m[2], m[3] as TileKind, +m[4], +m[5], +m[6])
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
    const worldLayers = new WorldLayers(m, setOnShow, FIRST_OVERLAY)
    m.on('style.load', () => {
      m.setProjection({ type: 'globe' })
      addOverlays(m)
      setMap(m)
      setLayers(worldLayers)
    })
    m.on('click', (e) => {
      const { lat, lng } = e.lngLat.wrap()
      if (keyRef.current) setSpot({ key: keyRef.current, lat, lon: lng })
    })
    return () => {
      worldLayers.dispose()
      setLayers(null)
      setMap(null)
      m.remove()
    }
  }, [])

  // Each frame and mode is drawn in fresh layers that replace the old once loaded.
  useEffect(() => {
    if (layers && key) layers.show(key, mode, frame)
  }, [layers, key, mode, frame])

  // Boundaries, motion arrows and hotspots for the frame on show (the last
  // ones stay up while the next load).
  const vectors = useLastDefined(
    useQuery(key ? `vectors:${key}:${frame}` : null, () => client.vectors(key!, frame)).data,
  )
  useEffect(() => {
    if (map && vectors) setOverlayData(map, vectors)
  }, [map, vectors])
  useEffect(() => {
    if (map) showOverlays(map, overlays)
  }, [map, overlays])

  useEffect(() => {
    if (!map || !shown) return
    const marker = placeMarker().setLngLat([shown.lon, shown.lat]).addTo(map)
    return () => {
      marker.remove()
    }
  }, [map, shown])

  // Asked again once the history is complete, so its chart covers all of it.
  const complete = ready >= total
  const probed = useQuery(
    shown ? `probe:${shown.key}:${frame}:${shown.lat},${shown.lon}:${complete}` : null,
    () => client.probe(shown!.key, frame, shown!.lat, shown!.lon),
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
            { value: 'age', label: 'Seafloor age' },
          ]}
        />
        <button aria-pressed={side === 'planet'} onClick={() => toggleSide('planet')}>
          Planet
        </button>
        <button aria-pressed={side === 'about'} onClick={() => toggleSide('about')}>
          How this works
        </button>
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
        {summary && (
          <div className="world-bottom">
            <div className="world-legend panel small">
              <p>{LEGENDS[mode]}</p>
              <div className="world-overlays" role="group" aria-label="Show on the map">
                {(
                  [
                    ['boundaries', 'Plate boundaries'],
                    ['motion', 'Plate motion'],
                    ['hotspots', 'Hotspots'],
                  ] as const
                ).map(([id, label]) => (
                  <label key={id}>
                    <input
                      type="checkbox"
                      checked={overlays[id]}
                      onChange={(e) => setOverlays({ ...overlays, [id]: e.target.checked })}
                    />
                    {label}
                  </label>
                ))}
              </div>
              {overlays.boundaries && (
                <ul className="world-key">
                  <li>
                    <span style={{ background: BOUNDARY_COLORS.convergent }} /> Plates meeting
                  </li>
                  <li>
                    <span style={{ background: BOUNDARY_COLORS.divergent }} /> Pulling apart
                  </li>
                  <li>
                    <span className="dashed" style={{ color: BOUNDARY_COLORS.transform }} /> Sliding
                    past
                  </li>
                </ul>
              )}
              {overlays.motion && (
                <p className="muted">Arrows: where the ground will be in 20 million years.</p>
              )}
            </div>
            <WorldTimeSlider
              frame={frame}
              ready={ready}
              total={total}
              frameMyr={summary.frameMyr}
              playing={playing}
              onChange={(f) => {
                setPlaying(false)
                setPicked({ key: summary.key, frame: f })
              }}
              onPlay={() => {
                if (frame >= total - 1) setPicked({ key: summary.key, frame: 0 })
                setPlaying(true)
              }}
              onPause={() => setPlaying(false)}
            />
          </div>
        )}
        {side === 'about' && <HowItWorks onClose={() => setSide(null)} />}
        {side === 'planet' && (
          <WorldControls params={params} onChange={open} onClose={() => setSide(null)} />
        )}
        {shown && (
          <WorldPanel
            lat={shown.lat}
            lon={shown.lon}
            ma={ma}
            query={probed}
            onClose={() => setSpot(null)}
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
