import { memo, Suspense, useEffect } from 'react'
import { getLayer } from '../layers/registry'
import { ErrorBoundary } from './ErrorBoundary'
import { reverseGeocode } from '../lib/geocode'
import { useQuery } from '../lib/useQuery'
import { layerSupports, type LayerDef } from '../layers/types'
import { useSettledValue } from '../lib/useSettledValue'
import type { Place } from '../state/store'
import { useAppStore } from '../state/store'

function formatCoord(value: number, pos: string, neg: string): string {
  return `${Math.abs(value).toFixed(3)}° ${value >= 0 ? pos : neg}`
}

export function PlacePanel() {
  const place = useAppStore((s) => s.place)
  // Panels follow the slider once it rests, not on every step of a drag.
  const year = useSettledValue(useAppStore((s) => s.year))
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
        panels.map((l) => <PanelSection key={l!.id} layer={l!} place={place} year={year} />)
      )}
    </aside>
  )
}

/** Memoized so a panel re-renders only when its place or (settled) year changes. */
const PanelSection = memo(function PanelSection({
  layer,
  place,
  year,
}: {
  layer: LayerDef
  place: Place
  year: number
}) {
  const Panel = layer.Panel!
  return (
    <section>
      <h3>{layer.name}</h3>
      <ErrorBoundary
        resetKey={`${place.lat},${place.lon},${year}`}
        fallback={(reset) => (
          <p className="muted small">
            This section couldn't be shown.{' '}
            <button className="link-button" onClick={reset}>
              Try again
            </button>
          </p>
        )}
      >
        <Suspense fallback={<p className="muted small">Loading…</p>}>
          <Panel place={place} year={year} />
        </Suspense>
      </ErrorBoundary>
    </section>
  )
})
