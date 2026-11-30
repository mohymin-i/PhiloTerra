import { useEffect, useState } from 'react'
import { searchPlaces, type GeocodeResult } from '../lib/geocode'
import { useAppStore } from '../state/store'

export function SearchBox() {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<GeocodeResult[]>([])
  const [error, setError] = useState(false)

  // Debounced so typing doesn't send a request per keystroke.
  useEffect(() => {
    if (query.trim().length < 2) return
    let cancelled = false
    const timer = setTimeout(() => {
      searchPlaces(query)
        .then((r) => {
          if (!cancelled) {
            setResults(r)
            setError(false)
          }
        })
        .catch((e: unknown) => {
          console.warn('PhiloTerra: place search failed', e)
          if (cancelled) return
          // Don't leave an earlier query's results under the error.
          setResults([])
          setError(true)
        })
    }, 400)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [query])

  // Results and errors belong to a query; an emptied box shows neither.
  const searching = query.trim().length >= 2
  const shown = searching ? results : []

  function choose(r: GeocodeResult) {
    const { setPlace, flyTo } = useAppStore.getState()
    setPlace({ lat: r.lat, lon: r.lon, name: r.label })
    flyTo({ lat: r.lat, lon: r.lon, zoom: r.zoom })
    setQuery('')
  }

  return (
    <div className="search panel">
      <input
        type="search"
        placeholder="Search places…"
        aria-label="Search for a place"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && shown[0] && choose(shown[0])}
      />
      {error && searching && <p className="muted small">Search is unavailable right now.</p>}
      {shown.length > 0 && (
        <ul className="search-results">
          {shown.map((r) => (
            <li key={`${r.lat},${r.lon},${r.label}`}>
              <button onClick={() => choose(r)}>{r.label}</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
