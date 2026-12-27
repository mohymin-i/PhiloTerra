import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { searchPlaces, type GeocodeResult } from '../lib/geocode'
import { useAppStore } from '../state/store'
import { SearchIcon } from './icons'
import { Skeleton } from './ui'

/** Answers for one query: its results, or that the search failed. */
type Answer = { query: string; results: GeocodeResult[] } | { query: string; failed: true }

/** Fewer letters than this don't search (Photon's answers would be noise). */
const MIN_LETTERS = 2

/** Where the box folds down to its magnifier when not in use (index.css). */
const FOLDS = '(max-width: 480px)'

/** How many places a search found, in words. */
const countOf = (n: number, q: string) =>
  n === 0 ? `No places found for “${q}”.` : n === 1 ? '1 place found.' : `${n} places found.`

/**
 * Place search, as a combobox: results list under the box, arrow keys move
 * through them, Enter picks (the first, if none is highlighted), Escape or a
 * press elsewhere hides the list.
 */
export function SearchBox() {
  const [query, setQuery] = useState('')
  const [answer, setAnswer] = useState<Answer | null>(null)
  const [attempt, setAttempt] = useState(0)
  // The list shows while the box is in use; Escape or a press outside hides it.
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const box = useRef<HTMLDivElement>(null)
  const field = useRef<HTMLInputElement>(null)
  const listId = useId()
  const q = query.trim()
  const searching = q.length >= MIN_LETTERS

  // Debounced so typing doesn't send a request per keystroke.
  useEffect(() => {
    if (!searching) return
    let cancelled = false
    const timer = setTimeout(() => {
      searchPlaces(q).then(
        (results) => !cancelled && setAnswer({ query: q, results }),
        (e: unknown) => {
          console.warn('PhiloTerra: place search failed', e)
          if (!cancelled) setAnswer({ query: q, failed: true })
        },
      )
    }, 400)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [q, searching, attempt])

  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [open])

  // Only the answer to what is in the box now: an older one would be misleading.
  const current = searching && answer?.query === q ? answer : null
  const results = current && 'results' in current ? current.results : []
  const shown = open && searching

  function choose(r: GeocodeResult) {
    const { setPlace, flyTo } = useAppStore.getState()
    setPlace({ lat: r.lat, lon: r.lon, name: r.label })
    flyTo({ lat: r.lat, lon: r.lon, zoom: r.zoom })
    setQuery('')
    setActive(-1)
    // On phones the box folds away again (and the keyboard goes) to show the place.
    if (window.matchMedia(FOLDS).matches) field.current?.blur()
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (results.length === 0) return
      e.preventDefault()
      setOpen(true)
      const step = e.key === 'ArrowDown' ? 1 : -1
      setActive((a) => {
        const next = a + step
        return next < 0 ? results.length - 1 : next >= results.length ? 0 : next
      })
    } else if (e.key === 'Enter') {
      const pick = results[active] ?? results[0]
      if (shown && pick) choose(pick)
    } else if (e.key === 'Escape') {
      // First Escape hides the list, the next empties the box.
      if (shown) setOpen(false)
      else setQuery('')
    }
  }

  const activeId = shown && results[active] ? `${listId}-${active}` : undefined

  return (
    <div className="search panel" role="search" ref={box}>
      <div className="search-field">
        <SearchIcon />
        <input
          ref={field}
          type="search"
          role="combobox"
          placeholder="Search places…"
          aria-label="Search for a place"
          aria-autocomplete="list"
          aria-expanded={shown && results.length > 0}
          aria-controls={listId}
          aria-activedescendant={activeId}
          autoComplete="off"
          spellCheck={false}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setOpen(true)
            setActive(-1)
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
        />
      </div>
      {/* Always on the page, or screen readers can miss what appears in it. */}
      <p className="sr-only" role="status">
        {shown && current && 'results' in current && countOf(results.length, q)}
      </p>
      {shown && current === null && (
        <div className="search-skeleton">
          <Skeleton lines={4} label="Searching…" />
        </div>
      )}
      {shown && current && 'failed' in current && (
        <p className="search-note muted small" role="alert">
          Search is unavailable right now.{' '}
          <button
            className="link-button"
            // As the results do: a press that took the focus (as Safari's and
            // Firefox's do from a button) would fold the box away on phones.
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => {
              setAnswer(null)
              setAttempt((n) => n + 1)
            }}
          >
            Try again
          </button>
        </p>
      )}
      {shown && current && 'results' in current && results.length === 0 && (
        <p className="search-note muted small" aria-hidden="true">
          {countOf(0, q)}
        </p>
      )}
      <ul
        className="search-results"
        id={listId}
        role="listbox"
        aria-label="Places"
        hidden={!shown || results.length === 0}
      >
        {shown &&
          results.map((r, i) => {
            const [name, ...where] = r.label.split(', ')
            return (
              <li
                key={`${r.lat},${r.lon},${r.label}`}
                id={`${listId}-${i}`}
                // Each result rises in a moment after the one above it.
                style={{ '--i': i } as CSSProperties}
                role="option"
                aria-selected={i === active}
                // Keeps the focus in the box, so the list doesn't close before the click.
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => choose(r)}
                onPointerMove={() => setActive(i)}
              >
                <span>{name}</span>
                {where.length > 0 && <span className="muted small">{where.join(', ')}</span>}
              </li>
            )
          })}
      </ul>
    </div>
  )
}
