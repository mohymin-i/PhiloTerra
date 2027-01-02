import { Suspense, useEffect, useEffectEvent, useRef, useState } from 'react'
import { Map as MlMap, type LngLat } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import './maplibreWorker'
import { useAppStore, type MapView, type Place } from '../state/store'
import { DEFAULT_VIEW } from '../state/url'
import { getLayer } from '../layers/registry'
import { ErrorBoundary } from '../components/ErrorBoundary'
import { JumpBanner } from '../components/JumpBanner'
import { INTERACTIVE_PREFIX } from './useGeoJsonLayer'
import { rememberBaseLayers } from './baseLayers'
import { addControls } from './controls'
import { addKeyboardPick } from './keyboardPick'
import { centreInFreeArea, panelPadding, revealOffset } from './freeArea'
import { placeMarker } from './placeMarker'
import { layerSupports, pastLayer } from '../layers/types'
import { retryFailedTiles, type TileRetry } from './tileRetry'
import { timeModeOf } from '../time/time'
import { flightMs } from './flight'
import { PastCoastlines } from './PastCoastlines'
import { StoryMap } from '../stories/StoryMap'
import { useStoryStore } from '../stories/store'
import { STYLE_URL } from './styleUrl'

export function GlobeMap() {
  const container = useRef<HTMLDivElement>(null)
  const [map, setMap] = useState<MlMap | null>(null)
  const mapRef = useRef<MlMap | null>(null)
  // The base style failed to load (offline, flaky mobile data, DNS…).
  const [failed, setFailed] = useState(false)
  // Tiles in view that still failed after retrying (see tileRetry.ts).
  const [missingTiles, setMissingTiles] = useState(0)
  const tileRetry = useRef<TileRetry | null>(null)
  // Why a click on a map of another time selected nothing, and the year it was for.
  const [clickNote, setClickNote] = useState<{ text: string; year: number } | null>(null)
  const clicks = useRef(0)
  const centring = useRef<ReturnType<typeof centreInFreeArea> | null>(null)

  // Create the map once.
  useEffect(() => {
    const { view } = useAppStore.getState()
    const m = new MlMap({
      container: container.current!,
      style: STYLE_URL,
      center: [view.lon, view.lat],
      zoom: view.zoom,
      attributionControl: { compact: true },
    })
    const stopMovingControls = addControls(m)
    const stopMeasuringCredits = measureCredits(m)
    m.on('moveend', (e) => {
      // A story moves the map for itself; the app's own view waits for it to close.
      if (useStoryStore.getState().story) return
      // The default view, only fitted to the screen (from the first fit on,
      // through resizes), stays the default: kept out of the link, it fits
      // the screen the link is opened on.
      const store = useAppStore.getState()
      const fitted = 'centring' in e || centring.current?.untouched()
      if (store.view === DEFAULT_VIEW && fitted) return
      const c = m.getCenter()
      store.setView({ lat: c.lat, lon: c.lng, zoom: m.getZoom() })
    })

    mapRef.current = m
    let styleLoaded = false
    m.on('style.load', () => {
      styleLoaded = true
      setFailed(false)
      // Before any app layer exists, so deep time knows which layers are the modern map.
      rememberBaseLayers(m)
      m.setProjection({ type: 'globe' })
      // The Earth sits in the middle of what the panels leave free, so a link
      // centres its place on any screen; without a view in the link, the
      // whole Earth is fitted to the screen it opens on.
      if (!centring.current) {
        const { view } = useAppStore.getState()
        centring.current = centreInFreeArea(m, view, view === DEFAULT_VIEW)
      }
      setMap(m)
    })
    // Errors before the style loads leave a blank map. Later ones are mostly
    // tiles, which MapLibre never asks for again: retry those, or a square of
    // the map would stay blank.
    m.on('error', () => {
      if (!styleLoaded) setFailed(true)
    })
    tileRetry.current = retryFailedTiles(m, setMissingTiles)
    const pick = (lngLat: LngLat, byKeyboard = false) => {
      // In a story only its places can be tapped.
      if (useStoryStore.getState().story) return
      const { lat, lng } = lngLat.wrap()
      const select = (place: Place) => {
        setClickNote(null)
        useAppStore.getState().setPlace(place)
        // Once the place panel has opened, move the place out from under it (or the slider).
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            const at = m.project(lngLat)
            const { clientWidth: width, clientHeight: height } = m.getContainer()
            const covered = panelPadding(m.getContainer())
            const [dx, dy] = revealOffset(at, { width, height }, covered)
            if (dx || dy) m.panBy([dx, dy], { duration: 300 })
            // On to what was asked for; closing the panel comes back to the map.
            if (byKeyboard) {
              document
                .querySelector<HTMLElement>('.place-panel:not([data-closing])')
                ?.focus({ preventScroll: true })
            }
          }),
        )
      }
      // A map of another time stands for the ground that was there, now elsewhere.
      const { activeLayers, year } = useAppStore.getState()
      const past = pastLayer(activeLayers.map(getLayer), year)
      if (!past?.placeAt) return select({ lat, lon: lng })
      const click = ++clicks.current
      past.placeAt(lat, lng, year).then(
        (at) => {
          if (click !== clicks.current) return
          if ('none' in at) setClickNote({ text: at.none, year })
          else select(at)
        },
        (error: unknown) => {
          if (click !== clicks.current) return
          console.error(error)
          setClickNote({ text: "Couldn't work out which place on today's Earth was here.", year })
        },
      )
    }
    m.on('click', (e) => {
      // Clicks on a layer's dots open that layer's popup instead.
      const interactive = m.getLayersOrder().filter((id) => id.startsWith(INTERACTIVE_PREFIX))
      if (interactive.length && m.queryRenderedFeatures(e.point, { layers: interactive }).length) {
        return
      }
      pick(e.lngLat)
    })
    const stopKeyboardPick = addKeyboardPick(m, (at) => pick(at, true))

    return () => {
      stopMovingControls()
      stopKeyboardPick()
      stopMeasuringCredits()
      centring.current?.stop()
      centring.current = null
      tileRetry.current?.stop()
      tileRetry.current = null
      setMap(null)
      mapRef.current = null
      m.remove()
    }
  }, [])

  // Once a place's panel closes, the Earth glides back to the middle of the map.
  const placeOpen = useAppStore((s) => s.place !== null)
  useEffect(() => {
    if (!placeOpen) centring.current?.recentre()
  }, [placeOpen])

  return (
    <div className="map-root">
      <div ref={container} className="map-canvas" />
      {map && (
        <MapChildren
          map={map}
          missingTiles={missingTiles}
          retryTiles={() => tileRetry.current?.retryNow()}
          clickNote={clickNote}
          closeClickNote={() => setClickNote(null)}
          showWholeEarth={() => centring.current?.showWhole()}
        />
      )}
      {failed && (
        <div className="map-error panel" role="alert">
          <p>The map couldn't load. Check your connection.</p>
          <button
            onClick={() => {
              setFailed(false)
              mapRef.current?.setStyle(STYLE_URL)
            }}
          >
            Try again
          </button>
        </div>
      )}
    </div>
  )
}

/** Whether a flight is to the view the app opens on, which is fitted to the screen. */
const isDefaultView = (v: MapView) =>
  v.lat === DEFAULT_VIEW.lat && v.lon === DEFAULT_VIEW.lon && v.zoom === DEFAULT_VIEW.zoom

/** Things that need a loaded map: place marker, fly requests and feature layers. */
function MapChildren({
  map,
  missingTiles,
  retryTiles,
  clickNote,
  closeClickNote,
  showWholeEarth,
}: {
  map: MlMap
  missingTiles: number
  retryTiles: () => void
  clickNote: { text: string; year: number } | null
  closeClickNote: () => void
  /** Back to the view the app opens on. */
  showWholeEarth: () => void
}) {
  const story = useStoryStore((s) => s.story)
  const step = useStoryStore((s) => s.step)
  const place = useAppStore((s) => s.place)
  const flyRequest = useAppStore((s) => s.flyRequest)
  const activeLayers = useAppStore((s) => s.activeLayers)
  const year = useAppStore((s) => s.year)

  const hideMarker = activeLayers.some((id) => {
    const l = getLayer(id)
    return l?.hidesPlaceMarker && layerSupports(l, year)
  })

  useEffect(() => {
    if (!place || hideMarker) return
    const marker = placeMarker().setLngLat([place.lon, place.lat]).addTo(map)
    return () => {
      marker.remove()
    }
  }, [map, place, hideMarker])

  const showLatestWhole = useEffectEvent(showWholeEarth)
  useEffect(() => {
    if (!flyRequest) return
    if (isDefaultView(flyRequest)) return showLatestWhole()
    const fly = (to: { lat: number; lon: number }) => {
      const c = map.getCenter()
      const { clientWidth, clientHeight } = map.getContainer()
      map.flyTo({
        center: [to.lon, to.lat],
        zoom: flyRequest.zoom,
        padding: panelPadding(map.getContainer()),
        // Capped, so a long flight doesn't hold up the new place's map for seconds.
        duration: flightMs(
          { lat: c.lat, lon: c.lng, zoom: map.getZoom() },
          { ...to, zoom: flyRequest.zoom },
          Math.max(clientWidth, clientHeight),
        ),
      })
    }
    // On a map of another time, a place's ground lies elsewhere: fly there.
    const { activeLayers, year } = useAppStore.getState()
    const past = pastLayer(activeLayers.map(getLayer), year)
    if (!past?.mapPosition) return fly(flyRequest)
    let current = true
    past.mapPosition(flyRequest.lat, flyRequest.lon, year).then(
      (at) => current && fly(at ?? flyRequest),
      (error: unknown) => {
        // The layer shows its own load error; the flight still goes to today's spot.
        console.error(error)
        if (current) fly(flyRequest)
      },
    )
    return () => {
      current = false
    }
  }, [map, flyRequest])

  // Layers render only their status lines (if any); those stack above the map.
  return (
    <div className="map-status-stack">
      <JumpBanner />
      {missingTiles > 0 && (
        <div className="map-status panel" role="alert">
          Part of the map couldn't load.{' '}
          <button className="link-button" onClick={retryTiles}>
            Try again
          </button>
        </div>
      )}
      {/* Only while the map it was about is on show. */}
      {clickNote?.year === year && (
        <div className="map-status panel" role="status">
          {clickNote.text}{' '}
          <button className="link-button" onClick={closeClickNote}>
            OK
          </button>
        </div>
      )}
      {/* Deep time draws its own Earth. First, so the layers' areas and dots go over it. */}
      {timeModeOf(year) !== 'geologic' && (
        <ErrorBoundary
          fallback={(reset) => (
            <div className="map-status panel" role="alert">
              The coastlines of this time couldn't be shown.{' '}
              <button className="link-button" onClick={reset}>
                Try again
              </button>
            </div>
          )}
        >
          <PastCoastlines map={map} year={year} />
        </ErrorBoundary>
      )}
      {activeLayers.map((id) => {
        const layer = getLayer(id)
        if (!layer?.MapLayer || !layerSupports(layer, year)) return null
        const { MapLayer } = layer
        return (
          <ErrorBoundary
            key={id}
            fallback={(reset) => (
              <div className="map-status panel" role="alert">
                {layer.name} couldn't be shown.{' '}
                <button className="link-button" onClick={reset}>
                  Try again
                </button>
              </div>
            )}
          >
            <Suspense fallback={null}>
              <MapLayer map={map} year={year} />
            </Suspense>
          </ErrorBoundary>
        )
      })}
      {/* Last, so its places and the army's way go over the borders. */}
      {story && (
        <ErrorBoundary
          fallback={(reset) => (
            <div className="map-status panel" role="alert">
              The story's map couldn't be shown.{' '}
              <button className="link-button" onClick={reset}>
                Try again
              </button>
            </div>
          )}
        >
          <StoryMap key={story.id} map={map} story={story} step={step} />
        </ErrorBoundary>
      )}
    </div>
  )
}

/**
 * Keeps `--attribution-h` at the height of the map's credits, so the time
 * slider and the place panel sit above them however many lines they take
 * (on a phone the credits of several sources wrap onto two lines until the
 * first drag folds them away).
 */
function measureCredits(m: MlMap): () => void {
  const credits = m.getContainer().querySelector<HTMLElement>('.maplibregl-ctrl-attrib')
  if (!credits) return () => {}
  const root = document.documentElement
  const observer = new ResizeObserver(() => {
    root.style.setProperty('--attribution-h', `${credits.offsetHeight}px`)
  })
  observer.observe(credits)
  return () => {
    observer.disconnect()
    root.style.removeProperty('--attribution-h')
  }
}
