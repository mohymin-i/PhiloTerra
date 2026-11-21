import { useEffect, useRef, useState } from 'react'
import { GlobeControl, Map as MlMap, Marker, NavigationControl } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { useAppStore } from '../state/store'
import { reverseGeocode } from '../lib/geocode'
import { getLayer } from '../layers/registry'
import { layerSupports } from '../layers/types'

/** Free OpenStreetMap vector tiles, no API key required. */
const STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty'

export function GlobeMap() {
  const container = useRef<HTMLDivElement>(null)
  const [map, setMap] = useState<MlMap | null>(null)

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

    m.on('style.load', () => {
      m.setProjection({ type: 'globe' })
      setMap(m)
    })
    m.on('moveend', () => {
      const c = m.getCenter()
      useAppStore.getState().setView({ lat: c.lat, lon: c.lng, zoom: m.getZoom() })
    })
    m.on('click', (e) => {
      const { lat, lng } = e.lngLat.wrap()
      const { setPlace } = useAppStore.getState()
      setPlace({ lat, lon: lng })
      reverseGeocode(lat, lng)
        .then((name) => {
          const current = useAppStore.getState().place
          if (name && current && current.lat === lat && current.lon === lng) {
            setPlace({ ...current, name })
          }
        })
        .catch(() => {})
    })

    return () => {
      setMap(null)
      m.remove()
    }
  }, [])

  return (
    <div className="map-root">
      <div ref={container} className="map-canvas" />
      {map && <MapChildren map={map} />}
    </div>
  )
}

/** Things that need a loaded map: place marker, fly requests and feature layers. */
function MapChildren({ map }: { map: MlMap }) {
  const place = useAppStore((s) => s.place)
  const flyRequest = useAppStore((s) => s.flyRequest)
  const activeLayers = useAppStore((s) => s.activeLayers)
  const year = useAppStore((s) => s.year)

  useEffect(() => {
    if (!place) return
    const marker = new Marker({ color: '#f5b642' }).setLngLat([place.lon, place.lat]).addTo(map)
    return () => {
      marker.remove()
    }
  }, [map, place])

  useEffect(() => {
    if (flyRequest) map.flyTo({ center: [flyRequest.lon, flyRequest.lat], zoom: flyRequest.zoom })
  }, [map, flyRequest])

  return (
    <>
      {activeLayers.map((id) => {
        const layer = getLayer(id)
        if (!layer?.MapLayer || !layerSupports(layer, year)) return null
        const { MapLayer } = layer
        return <MapLayer key={id} map={map} year={year} />
      })}
    </>
  )
}
