import { Suspense, useEffect, useRef, useState } from 'react'
import { GlobeControl, Map as MlMap, NavigationControl } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import './maplibreWorker'
import { useAppStore } from '../state/store'
import { getLayer } from '../layers/registry'
import { ErrorBoundary } from '../components/ErrorBoundary'
import { INTERACTIVE_PREFIX } from './useGeoJsonLayer'
import { rememberBaseLayers } from './baseLayers'
import { placeMarker } from './placeMarker'
import { layerSupports } from '../layers/types'

/** Free OpenStreetMap vector tiles, no API key required. */
const STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty'

export function GlobeMap() {
  const container = useRef<HTMLDivElement>(null)
  const [map, setMap] = useState<MlMap | null>(null)
  const mapRef = useRef<MlMap | null>(null)
  // The base style failed to load (offline, flaky mobile data, DNS…).
  const [failed, setFailed] = useState(false)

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
    // Phones put the controls at the top so they don't collide with the panels.
    const corner = window.matchMedia('(max-width: 700px)').matches ? 'top-right' : 'bottom-right'
    m.addControl(new GlobeControl(), corner)
    m.addControl(
      new NavigationControl({ showZoom: !window.matchMedia('(pointer: coarse)').matches }),
      corner,
    )

    mapRef.current = m
    let styleLoaded = false
    m.on('style.load', () => {
      styleLoaded = true
      setFailed(false)
      // Before any app layer exists, so deep time knows which layers are the modern map.
      rememberBaseLayers(m)
      m.setProjection({ type: 'globe' })
      setMap(m)
    })
    // Errors before the style loads leave a blank map; later ones are just tiles.
    m.on('error', () => {
      if (!styleLoaded) setFailed(true)
    })
    m.on('moveend', () => {
      const c = m.getCenter()
      useAppStore.getState().setView({ lat: c.lat, lon: c.lng, zoom: m.getZoom() })
    })
    m.on('click', (e) => {
      // Clicks on a layer's dots open that layer's popup instead.
      const interactive = m.getLayersOrder().filter((id) => id.startsWith(INTERACTIVE_PREFIX))
      if (interactive.length && m.queryRenderedFeatures(e.point, { layers: interactive }).length) {
        return
      }
      const { lat, lng } = e.lngLat.wrap()
      useAppStore.getState().setPlace({ lat, lon: lng })
    })

    return () => {
      setMap(null)
      mapRef.current = null
      m.remove()
    }
  }, [])

  return (
    <div className="map-root">
      <div ref={container} className="map-canvas" />
      {map && <MapChildren map={map} />}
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

/** Things that need a loaded map: place marker, fly requests and feature layers. */
function MapChildren({ map }: { map: MlMap }) {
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

  useEffect(() => {
    if (flyRequest) map.flyTo({ center: [flyRequest.lon, flyRequest.lat], zoom: flyRequest.zoom })
  }, [map, flyRequest])

  // Layers render only their status lines (if any); those stack above the map.
  return (
    <div className="map-status-stack">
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
    </div>
  )
}
