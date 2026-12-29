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
import { Switch } from '../../components/ui'
import { shareUrl } from '../../explore/bookmarks'
import { WORLD_HISTORY_RELEASED } from '../../features'
import { share } from '../../lib/share'
import { useQuery, type QueryResult } from '../../lib/useQuery'
import { formatFlow, formatPrecipitation, formatTemperature } from '../../lib/units'
import { useSettledValue } from '../../lib/useSettledValue'
import { flightMs } from '../../map/flight'
import { placeMarker } from '../../map/placeMarker'
import { useAppStore } from '../../state/store'
import type { Place } from '../almanac'
import { WorldClient } from '../client'
import type { ClimateSummary } from '../messages'
import { climateKey, geologyKey, withClimate, type WorldParams } from '../params'
import { useWorldStore } from '../store'
import type { TileKind } from '../tiles'
import { worldLinkHash } from '../url'
import { CURRENT_STEP, RIVER_MIN, type CurrentLines } from '../vectors'
import { AlmanacPanel } from './AlmanacPanel'
import { HowItWorks } from './HowItWorks'
import {
  addOverlays,
  BOUNDARY_COLORS,
  CURRENT_COLORS,
  FIRST_OVERLAY,
  RIVER_COLOR,
  setCurrentData,
  setOverlayData,
  setRiverData,
  showOverlays,
  type Overlay,
} from './overlays'
import { WorldControls } from './WorldControls'
import { WorldPanel } from './WorldPanel'
import { PROTOCOL, WorldLayers, type Mode, type Shown } from './worldLayers'
import { WorldTimeSlider } from './WorldTimeSlider'

const TILE_URL = /^ptworld:\/\/([^/]+)\/(\d+)\/([a-z]+)\/([^/]+)\/(\d+)\/(\d+)\/(\d+)$/
/**
 * While the history is worked out, the view moves to the newest frame once
 * the frame on show has drawn, and at most this often: each move redraws
 * every tile in view (and works out that moment's climate for a climate
 * map), while the history goes on in a worker of its own.
 */
const FOLLOW_MS = 1500
/** How long Play shows each frame (10 million years). */
const PLAY_MS = 700

// The world map's own colours, like the Earth map's style: space around the
// globe, and open sea while tiles load (the height ramp is in worldLayers.ts).
const SPACE = '#05070d'
const STYLE: StyleSpecification = {
  version: 8,
  // OpenFreeMap's fonts, as the Earth map uses, for the names of places.
  glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
  sources: {},
  layers: [{ id: 'world-sea', type: 'background', paint: { 'background-color': '#1f5d94' } }],
}
const MODES: { value: Mode; label: string; legend: string }[] = [
  {
    value: 'surface',
    label: 'Surface',
    legend:
      'What covers the ground, from its climate: rainforest, savanna, desert, steppe, forest, taiga, tundra and ice; the sea by depth.',
  },
  {
    value: 'elevation',
    label: 'Elevation',
    legend:
      'Height comes from the crust: thick continental crust floats high, and ocean floor sinks as it ages. Tap anywhere to see why.',
  },
  {
    value: 'zones',
    label: 'Climate zones',
    legend:
      'Köppen–Geiger climate zones, in their usual colours: tropical blues, dry reds and yellows, temperate greens (olive where summers are dry), continental teal (violet where a season is dry), polar greys.',
  },
  {
    value: 'temperature',
    label: 'Temperature',
    legend: 'Yearly average temperature, from cold blue to hot red; mountains are colder.',
  },
  {
    value: 'rain',
    label: 'Rainfall',
    legend:
      'Rain and snow in a year, from dry pale yellow to wet blue: wettest where air rises and on windward slopes.',
  },
  {
    value: 'plates',
    label: 'Plates',
    legend: WORLD_HISTORY_RELEASED
      ? 'Each colour is a plate, lighter where it carries a continent. Press Play to watch them drift; tap a spot to see where its plate is heading.'
      : 'Each colour is a plate, lighter where it carries a continent. Turn on Plate motion to see where they are heading, or tap a spot for its plate’s speed.',
  },
  {
    value: 'age',
    label: 'Seafloor age',
    legend:
      'Ocean floor by age: palest at the ridges where it forms, darkest where it is oldest (200 million years and more). Continents in grey.',
  },
]
/** The Surface and Climate zones maps' keys on a world without life. */
const LIFELESS_LEGENDS: Partial<Record<Mode, string>> = {
  surface:
    'Bare ground, as no plants grow, by its rock: pale granite, dark basalt, buff sandstone and mud, dustier where it hardly rains, and ice; the sea by depth.',
}
const CLIMATE_MODES: Mode[] = ['surface', 'zones', 'temperature', 'rain']

/**
 * The zoom at which the whole globe fills most of the view: MapLibre draws
 * it about 143 × 2^zoom pixels across (measured).
 */
function fittingZoom(width: number, height: number): number {
  const across = 0.84 * Math.min(width, height)
  return Math.max(0.5, Math.min(3, Math.log2(across / 143)))
}

/** The panels on the left, one open at a time. */
type Side = 'planet' | 'almanac' | 'about'

function OpenWorld({ params }: { params: WorldParams }) {
  const { close, openNew, open } = useWorldStore.getState()
  const [client] = useState(() => new WorldClient())
  useEffect(() => () => client.dispose(), [client])

  // Rebuilt only when the geology changes, once a slider has rested.
  const settled = useSettledValue(params, 500)
  const built = useQuery(`world:${geologyKey(settled)}`, () => client.build(settled))
  const climate = climateKey(settled)
  const summary = built.data
  const key = summary?.key ?? null

  // Frames of the history worked out so far, reported by the worker.
  const [progress, setProgress] = useState<{ key: string; frames: number; error?: string }>()
  useEffect(
    () => client.onProgress((k, frames, error) => setProgress({ key: k, frames, error })),
    [client],
  )
  const total = summary?.totalFrames ?? 1
  const ready = summary ? Math.max(summary.frames, progress?.key === key ? progress.frames : 0) : 0
  const complete = ready >= total
  // The world on show: from its first frame with the history on a slider,
  // else once its history is complete, at the end of it.
  const shownKey = WORLD_HISTORY_RELEASED || complete ? key : null
  const keyRef = useRef(shownKey)
  useEffect(() => {
    keyRef.current = shownKey
  }, [shownKey])

  // The frame whose tiles have all loaded (see worldLayers.ts).
  const [drawn, setDrawn] = useState<Shown>()
  const onShow = drawn?.key === key ? drawn.frame : null

  // The newest frame, followed while the history is worked out: the view
  // moves on only once the frame on show has drawn, so each one does (a set
  // of tiles still loading is dropped for the next).
  const [followed, setFollowed] = useState<{ key: string; frame: number; at: number }>()
  const following = followed?.key === key ? followed : { frame: 0, at: 0 }
  useEffect(() => {
    if (!WORLD_HISTORY_RELEASED || !key || following.frame >= ready - 1) return
    if (onShow !== following.frame) return
    const wait = Math.max(0, following.at + FOLLOW_MS - Date.now())
    const t = setTimeout(() => setFollowed({ key, frame: ready - 1, at: Date.now() }), wait)
    return () => clearTimeout(t)
  }, [key, ready, onShow, following.frame, following.at])

  // The frame shown: the one picked on the slider, or else the newest one
  // (the last, without the slider).
  const [picked, setPicked] = useState<{ key: string; frame: number } | null>(null)
  const frame = !WORLD_HISTORY_RELEASED
    ? total - 1
    : picked && picked.key === key
      ? picked.frame
      : Math.min(following.frame, ready - 1)
  const ma = summary ? (total - 1 - frame) * summary.frameMyr : 0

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

  const [mode, setMode] = useState<Mode>('surface')
  const [spot, setSpot] = useState<{ key: string; lat: number; lon: number } | null>(null)
  const shown = spot && spot.key === key ? spot : null
  const [note, setNote] = useState('')
  const [side, setSide] = useState<Side | null>(null)
  const toggleSide = (which: Side) => setSide(side === which ? null : which)
  const [overlays, setOverlays] = useState<Record<Overlay, boolean>>({
    currents: false,
    rivers: true,
    boundaries: true,
    motion: false,
    hotspots: true,
    names: true,
  })
  // The key starts folded where it would cover most of the map (phones, short screens).
  const [keyOpen, setKeyOpen] = useState(
    () => !window.matchMedia('(max-width: 700px), (max-height: 500px)').matches,
  )
  const container = useRef<HTMLDivElement>(null)
  const [map, setMap] = useState<MlMap | null>(null)
  const [layers, setLayers] = useState<WorldLayers | null>(null)

  // Tiles are drawn by the worker and reach MapLibre through a custom protocol.
  useEffect(() => {
    addProtocol(PROTOCOL, async (request, abort) => {
      const m = TILE_URL.exec(request.url)
      if (!m) throw new Error(`Not a world tile: ${request.url}`)
      const data = await client.tile(
        m[1],
        +m[2],
        m[3] as TileKind,
        decodeURIComponent(m[4]),
        +m[5],
        +m[6],
        +m[7],
        abort.signal,
      )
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
    // On phones the spot's panel is a sheet over the bottom: the compass goes up top,
    // and moves when the phone turns.
    const nav = new NavigationControl({ showZoom: !window.matchMedia('(pointer: coarse)').matches })
    const upright = window.matchMedia('(max-width: 700px)')
    const placeNav = () => {
      if (m.hasControl(nav)) m.removeControl(nav)
      m.addControl(nav, upright.matches ? 'top-right' : 'bottom-right')
    }
    placeNav()
    upright.addEventListener('change', placeNav)
    const worldLayers = new WorldLayers(m, setDrawn, FIRST_OVERLAY)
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
      upright.removeEventListener('change', placeNav)
      worldLayers.dispose()
      setLayers(null)
      setMap(null)
      m.remove()
    }
  }, [])

  // Each frame and mode is drawn in fresh layers that replace the old once loaded.
  useEffect(() => {
    if (layers && shownKey) layers.show(shownKey, mode, frame, climate)
  }, [layers, shownKey, mode, frame, climate])

  // The climate's global picture, for the legend of the climate maps.
  const climateSummary = useQuery(
    shownKey && CLIMATE_MODES.includes(mode) ? `climate:${shownKey}:${frame}:${climate}` : null,
    () => client.climate(shownKey!, frame, climate),
  )

  // Boundaries, motion arrows, hotspots and names. They change when the map
  // under them does: those of the frame before stay up until its tiles are replaced.
  const vectors = useQuery(shownKey ? `vectors:${shownKey}:${frame}` : null, () =>
    client.vectors(shownKey!, frame),
  ).data
  const frameDrawn = drawn !== undefined && drawn.key === shownKey && drawn.frame === frame
  useEffect(() => {
    if (map && vectors && frameDrawn) setOverlayData(map, vectors)
  }, [map, vectors, frameDrawn])
  // The rivers, likewise, for the climate too (asked for only while shown).
  const riverQuery = useQuery(
    overlays.rivers && shownKey ? `rivers:${shownKey}:${frame}:${climate}` : null,
    () => client.rivers(shownKey!, frame, climate),
  )
  const rivers = riverQuery.data
  const climateDrawn = frameDrawn && drawn.climate === climate
  // Life switched on or off, and the map still to follow.
  const changingLife =
    frameDrawn &&
    CLIMATE_MODES.includes(mode) &&
    withClimate(params, drawn.climate).life !== params.life
  useEffect(() => {
    if (map && rivers && climateDrawn) setRiverData(map, rivers)
  }, [map, rivers, climateDrawn])
  // And the ocean currents, which the winds (so the climate settings) drive.
  const currentQuery = useQuery(
    overlays.currents && shownKey ? `currents:${shownKey}:${frame}:${climate}` : null,
    () => client.currents(shownKey!, frame, climate),
  )
  const currents = currentQuery.data
  useEffect(() => {
    if (map && currents !== undefined && climateDrawn) {
      setCurrentData(map, currents ?? { type: 'FeatureCollection', features: [] })
    }
  }, [map, currents, climateDrawn])
  useEffect(() => {
    if (map) showOverlays(map, overlays, mode === 'plates')
  }, [map, overlays, mode])

  useEffect(() => {
    if (!map || !shown) return
    const marker = placeMarker().setLngLat([shown.lon, shown.lat]).addTo(map)
    return () => {
      marker.remove()
    }
  }, [map, shown])

  // Asked again once the history is complete, so its chart covers all of it.
  const probed = useQuery(
    shown ? `probe:${shown.key}:${frame}:${climate}:${shown.lat},${shown.lon}:${complete}` : null,
    () => client.probe(shown!.key, frame, climate, shown!.lat, shown!.lon),
  )

  // The whole world's facts, worked out while the Almanac is open.
  const almanac = useQuery(
    side === 'almanac' && shownKey ? `almanac:${shownKey}:${frame}:${climate}` : null,
    () => client.almanac(shownKey!, frame, climate),
  )
  /** Flies to a place picked in the Almanac and opens its panel. */
  function showPlace(place: Place, zoom: number) {
    if (!map || !shownKey) return
    const c = map.getCenter()
    const { clientWidth, clientHeight } = map.getContainer()
    const to = { lat: place.lat, lon: place.lon, zoom }
    const phone = window.matchMedia('(max-width: 700px)').matches
    map.flyTo({
      center: [place.lon, place.lat],
      zoom,
      // On phones the spot's panel covers the lower 55% of the map: put the
      // place in the middle of what is left.
      offset: [0, phone ? -0.275 * clientHeight : 0],
      duration: flightMs(
        { lat: c.lat, lon: c.lng, zoom: map.getZoom() },
        to,
        Math.max(clientWidth, clientHeight),
      ),
    })
    setSpot({ key: shownKey, lat: place.lat, lon: place.lon })
    // On phones the Almanac would cover the place and its panel.
    if (phone) setSide(null)
  }

  async function shareWorld() {
    // The world alone: the Earth place, view and moment left open are the sharer's own business.
    setNote(await share(`${params.seed}, an invented world`, shareUrl(worldLinkHash(params))))
  }

  return (
    <div className="world-view" role="dialog" aria-label={`${params.seed}, an invented world`}>
      <header className="world-bar panel">
        <h2>{params.seed}</h2>
        <label className="world-mode">
          <span className="sr-only">Map</span>
          <select value={mode} onChange={(e) => setMode(e.target.value as Mode)}>
            {MODES.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
        </label>
        <label className="world-life">
          <Switch checked={params.life} onChange={() => open({ ...params, life: !params.life })} />
          Life
        </label>
        <button aria-pressed={side === 'planet'} onClick={() => toggleSide('planet')}>
          Planet
        </button>
        <button aria-pressed={side === 'almanac'} onClick={() => toggleSide('almanac')}>
          Almanac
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
        {built.loading && WORLD_HISTORY_RELEASED && (
          <p className="world-message panel" role="status">
            Building {params.seed}…
          </p>
        )}
        {!WORLD_HISTORY_RELEASED && (built.loading || (summary && !complete)) && (
          <Forming
            name={params.seed}
            ready={ready}
            total={total}
            frameMyr={summary?.frameMyr}
            failed={progress?.key === key ? progress.error : undefined}
            onRetry={built.retry}
          />
        )}
        {shownKey && drawn?.key !== shownKey && (
          <p className="world-message panel" role="status">
            Drawing {params.seed}…
          </p>
        )}
        {changingLife && (
          <p className="world-message panel" role="status">
            {params.life ? `Bringing life to ${params.seed}…` : `Taking life from ${params.seed}…`}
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
        {summary && shownKey && (
          <div className={side ? 'world-bottom beside' : 'world-bottom'}>
            <details className="world-legend panel small" open={keyOpen}>
              <summary
                onClick={(e) => {
                  e.preventDefault()
                  setKeyOpen(!keyOpen)
                }}
              >
                Map key
              </summary>
              <p>
                {(!params.life && LIFELESS_LEGENDS[mode]) ||
                  MODES.find((m) => m.value === mode)!.legend}
              </p>
              {CLIMATE_MODES.includes(mode) && (
                <ClimateNote summary={climateSummary} life={settled.life} />
              )}
              <div className="world-overlays" role="group" aria-label="Show on the map">
                {(
                  [
                    ['rivers', 'Rivers'],
                    ['currents', 'Ocean currents'],
                    ['boundaries', 'Plate boundaries'],
                    ['motion', 'Plate motion'],
                    ['hotspots', 'Hotspots'],
                    ['names', 'Names'],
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
              {overlays.rivers && <RiverKey query={riverQuery} />}
              {overlays.currents && <CurrentKey query={currentQuery} />}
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
                <p className="muted">
                  The arrows point to where the ground will be in 20 million years.
                </p>
              )}
            </details>
            {WORLD_HISTORY_RELEASED && (
              <WorldTimeSlider
                frame={frame}
                ready={ready}
                total={total}
                frameMyr={summary.frameMyr}
                playing={playing}
                failed={progress?.key === key ? progress.error : undefined}
                onRetry={built.retry}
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
            )}
          </div>
        )}
        {side === 'about' && <HowItWorks onClose={() => setSide(null)} />}
        {side === 'almanac' && (
          <AlmanacPanel
            params={settled}
            query={almanac}
            onShow={showPlace}
            onClose={() => setSide(null)}
          />
        )}
        {side === 'planet' && (
          <WorldControls params={params} onChange={open} onClose={() => setSide(null)} />
        )}
        {shown && (
          <WorldPanel
            lat={shown.lat}
            lon={shown.lon}
            ma={ma}
            seed={params.seed}
            query={probed}
            onClose={() => setSpot(null)}
          />
        )}
      </div>
    </div>
  )
}

/**
 * While a world's history is worked out (without the slider, it is shown
 * only at the end): how far it has got, or why it stopped.
 */
function Forming({
  name,
  ready,
  total,
  frameMyr,
  failed,
  onRetry,
}: {
  name: string
  ready: number
  total: number
  /** Million years between frames, once the build has answered. */
  frameMyr?: number
  failed?: string
  onRetry?: () => void
}) {
  if (failed !== undefined) {
    return (
      <div className="world-message panel" role="alert">
        <p>
          {name}’s history stopped short: {failed}.
        </p>
        <button onClick={onRetry}>Try again</button>
      </div>
    )
  }
  return (
    <div className="world-message panel" role="status">
      <p>
        Forming {name}
        {frameMyr === undefined
          ? '…'
          : `: ${Math.max(0, ready - 1) * frameMyr} of ${(total - 1) * frameMyr} million years of drifting plates, rising mountains and rivers wearing them down…`}
      </p>
      <progress
        value={Math.max(0, ready - 1)}
        max={Math.max(1, total - 1)}
        aria-label={`Forming ${name}`}
      />
    </div>
  )
}

/** The rivers' key, or why they couldn't be shown. */
function RiverKey({ query }: { query: QueryResult<unknown> }) {
  const units = useAppStore((s) => s.units)
  if (query.error !== undefined) {
    return (
      <p className="muted" role="alert">
        Couldn't work out the rivers.{' '}
        <button className="link-button" onClick={query.retry}>
          Try again
        </button>
      </p>
    )
  }
  return (
    <ul className="world-key">
      <li>
        <span style={{ background: RIVER_COLOR }} /> Rivers carrying over{' '}
        {formatFlow(RIVER_MIN, units)}
      </li>
    </ul>
  )
}

/** The currents' key, or why there are none or they couldn't be shown. */
function CurrentKey({ query }: { query: QueryResult<CurrentLines | null> }) {
  const units = useAppStore((s) => s.units)
  if (query.error !== undefined) {
    return (
      <p className="muted" role="alert">
        Couldn't work out the ocean currents.{' '}
        <button className="link-button" onClick={query.retry}>
          Try again
        </button>
      </p>
    )
  }
  if (query.loading) return <p className="muted">Working out the ocean currents…</p>
  if (query.data === null) {
    return (
      <p className="muted" role="status">
        There are no ocean currents. On a tidally locked world the winds blow straight in towards
        the point under the star, which turns no currents in this model.
      </p>
    )
  }
  return (
    <>
      <ul className="world-key">
        <li>
          <span style={{ background: CURRENT_COLORS.warm }} /> Warm currents, heading polewards
        </li>
        <li>
          <span style={{ background: CURRENT_COLORS.cold }} /> Cold currents, heading for the
          equator
        </li>
      </ul>
      <p className="muted">
        Driven by the winds. Lines follow the water and crowd together where it runs strongest:{' '}
        {formatFlow(CURRENT_STEP, units)} flows between each line and the next.
      </p>
    </>
  )
}

/** The climate's regime and global averages, under a climate map's legend. */
function ClimateNote({ summary, life }: { summary: QueryResult<ClimateSummary>; life: boolean }) {
  const units = useAppStore((s) => s.units)
  if (summary.loading) return <p className="muted">Working out the climate…</p>
  if (summary.error !== undefined) {
    return (
      <p className="muted" role="alert">
        Couldn't work out the climate.{' '}
        <button className="link-button" onClick={summary.retry}>
          Try again
        </button>
      </p>
    )
  }
  const s = summary.data
  if (!s) return null
  if (s.regime === 'runaway') {
    return (
      <p role="status">
        This close to its star the oceans boil away in a runaway greenhouse, as on Venus. This
        simple climate model can’t say how hot the surface gets.
      </p>
    )
  }
  return (
    <>
      <p className="muted">
        {s.regime === 'snowball' ? 'Frozen over (a snowball world). ' : ''}
        On average {formatTemperature(s.meanTemperature, units, 1)}, and{' '}
        {formatPrecipitation(s.meanRain, units)} of rain and snow a year (Earth: about{' '}
        {formatTemperature(15, units)} and {formatPrecipitation(1000, units)}).
      </p>
      {s.landRain !== null && (
        <p className="muted">
          The land gets {formatPrecipitation(s.landRain, units)} a year.
          {!life &&
            ' With no plants to draw water up from the soil and give it back to the air, most of the rain runs off, so the rivers run fuller. Switch Life on to compare.'}
        </p>
      )}
    </>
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
