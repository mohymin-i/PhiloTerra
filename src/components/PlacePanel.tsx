import { getLayer } from '../layers/registry'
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
  if (!place) return null

  const panels = active.map(getLayer).filter((l) => l?.Panel && layerSupports(l, year))

  return (
    <aside className="place-panel panel" aria-label="Selected place">
      <header>
        <div>
          <h2>{place.name ?? 'Selected point'}</h2>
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
