import { useEffect } from 'react'
import { getLayer } from '../layers/registry'
import { reverseGeocode } from '../lib/geocode'
import { useQuery } from '../lib/useQuery'
import { layerSupports } from '../layers/types'
import { useAppStore } from '../state/store'

function formatCoord(value: number, pos: string, neg: string): string {
  return `${Math.abs(value).toFixed(3)}° ${value >= 0 ? pos : neg}`
}

export function PlacePanel() {
  const place = useAppStore((s) => s.place)
  const year = useAppStore((s) => s.year)
  const active = useAppStore((s) => s.activeLayers)
  const setPlace = useAppStore((s) => s.setPlace)
  // Name places that arrive without one (map clicks, shared links).
  const nameKey = place && !place.name ? `${place.lat.toFixed(3)},${place.lon.toFixed(3)}` : null
  const geocoded = useQuery(nameKey, () => reverseGeocode(place!.lat, place!.lon))
  // Keep the name on the place so other views (e.g. the planetarium) can show it.
  useEffect(() => {
    const p = useAppStore.getState().place
    if (geocoded.data && p && !p.name) setPlace({ ...p, name: geocoded.data })
  }, [geocoded.data, setPlace])
  if (!place) return null

  const panels = active.map(getLayer).filter((l) => l?.Panel && layerSupports(l, year))

  return (
    <aside className="place-panel panel" aria-label="Selected place">
      <header>
        <div>
          <h2>{place.name ?? geocoded.data ?? 'Selected point'}</h2>
          <p className="muted small">
            {formatCoord(place.lat, 'N', 'S')}, {formatCoord(place.lon, 'E', 'W')}
          </p>
        </div>
        <button aria-label="Close" onClick={() => setPlace(null)}>
          ×
        </button>
      </header>
      {panels.length === 0 ? (
        <p className="muted">Turn on layers to see what's here.</p>
      ) : (
        panels.map((l) => {
          const Panel = l!.Panel!
          return (
            <section key={l!.id}>
              <h3>{l!.name}</h3>
              <Panel place={place} year={year} />
            </section>
          )
        })
      )}
    </aside>
  )
}
