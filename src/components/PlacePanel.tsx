import { memo, Suspense, useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { getLayer } from '../layers/registry'
import { ErrorBoundary } from './ErrorBoundary'
import { CloseIcon } from './icons'
import { SectionLoading, useReportLoading } from './sectionLoading'
import { Skeleton } from './ui'
import { coordKey, formatLatitude, formatLongitude } from '../lib/geo'
import { reverseGeocodeDetails } from '../lib/geocode'
import { useQuery } from '../lib/useQuery'
import { useNearView } from '../lib/useNearView'
import { useLastDefined } from '../lib/useLastDefined'
import { usePresence } from '../lib/usePresence'
import { focusMap } from '../map/focusMap'
import { layerSupports, type LayerDef } from '../layers/types'
import { useSettledValue } from '../lib/useSettledValue'
import type { Place } from '../state/store'
import { useAppStore } from '../state/store'

/**
 * What to do first, until a place is picked: the globe alone doesn't say it
 * can be clicked. Gone for the rest of the visit once a place has been open.
 */
export function PlaceHint() {
  const place = useAppStore((s) => s.place)
  const [seen, setSeen] = useState(place !== null)
  useEffect(() => useAppStore.subscribe((s) => s.place && setSeen(true)), [])
  if (place || seen) return null
  return (
    <aside className="place-hint panel small" aria-label="Getting started">
      Tap or click anywhere on the globe to see what is known about it, then move the slider to
      change the moment.
    </aside>
  )
}

export function PlacePanel() {
  const selected = useAppStore((s) => s.place)
  const { ref: panel, present, closing } = usePresence<HTMLElement>(selected !== null)
  // The last place stays in the panel while it closes.
  const last = useLastDefined(selected ?? undefined)
  const place = present ? last : undefined
  // Panels follow the slider once it rests, not on every step of a drag.
  const year = useSettledValue(useAppStore((s) => s.year))
  const active = useAppStore((s) => s.activeLayers)
  const setPlace = useAppStore((s) => s.setPlace)
  // Name places that arrive without one (map clicks, shared links).
  const nameKey = place && !place.name ? `name:${coordKey(place, 3)}` : null
  const geocoded = useQuery(nameKey, async () => {
    return (await reverseGeocodeDetails(place!.lat, place!.lon)).name
  })
  // Keep the name on the place so other views (e.g. the planetarium) can show it.
  useEffect(() => {
    const p = useAppStore.getState().place
    if (geocoded.data && p && !p.name) setPlace({ ...p, name: geocoded.data })
  }, [geocoded.data, setPlace])
  if (!place) return null

  const panels = active.map(getLayer).filter((l) => l?.Panel && layerSupports(l, year))
  // In deep time and pre-history, the section on what the map shows leads.
  panels.sort((a, b) => Number(b!.leadsPanel ?? false) - Number(a!.leadsPanel ?? false))

  return (
    <aside
      ref={panel}
      className="place-panel panel"
      aria-label="Selected place"
      tabIndex={-1}
      data-closing={closing || undefined}
      inert={closing}
    >
      <header>
        {/* Keyed by the place, so a new one's name rises in where the last one's was. */}
        <div key={`${place.lat},${place.lon}`}>
          <h2>{place.name ?? geocoded.data ?? 'Selected point'}</h2>
          <p className="muted small coords">
            {formatLatitude(place.lat, 3)}, {formatLongitude(place.lon, 3)}
          </p>
          {geocoded.error !== undefined && (
            <p className="muted small" role="alert">
              Couldn't look up this place's name.{' '}
              <button className="link-button" onClick={geocoded.retry}>
                Try again
              </button>
            </p>
          )}
        </div>
        <button
          className="icon-button"
          aria-label="Close"
          onClick={() => {
            focusMap()
            setPlace(null)
          }}
        >
          <CloseIcon />
        </button>
      </header>
      {panels.length === 0 ? (
        <p className="muted">Turn on layers to see what's here.</p>
      ) : (
        panels.map((l) => (
          <PanelSection key={l!.id} layer={l!} place={place} year={year} root={panel} />
        ))
      )}
    </aside>
  )
}

/**
 * A section loads once it comes within half a panel of view, so a new place
 * fetches what's on screen (and just below it), not every section in the list.
 */
const NEAR_VIEW = '50% 0px'
/** Height of a section that hasn't been shown yet. */
const UNMEASURED_HEIGHT = 240
/**
 * Each layer's section height when last fully shown. A section waiting to
 * load, or loading, keeps it, so the sections below stay where they were
 * instead of sliding into view (and loading too) behind a few skeleton lines.
 */
const sectionHeights = new Map<string, number>()

/** A Suspense fallback that counts as loading for its section. */
function LoadingLines() {
  useReportLoading(true)
  return <Skeleton lines={3} />
}

/** Memoized so a panel re-renders only when its place or (settled) year changes. */
const PanelSection = memo(function PanelSection({
  layer,
  place,
  year,
  root,
}: {
  layer: LayerDef
  place: Place
  year: number
  root: RefObject<HTMLElement | null>
}) {
  const Panel = layer.Panel!
  const section = useRef<HTMLElement>(null)
  const near = useNearView(section, root, NEAR_VIEW)
  // Once shown for a place, a section stays when scrolled past.
  const placeKey = `${place.lat},${place.lon}`
  const [shownFor, setShownFor] = useState<string | null>(null)
  if (near && shownFor !== placeKey) setShownFor(placeKey)
  const shown = near || shownFor === placeKey

  // How many things inside are loading (see sectionLoading.ts).
  const [loading, setLoading] = useState(0)
  const reportLoading = useCallback(() => {
    setLoading((n) => n + 1)
    return () => setLoading((n) => n - 1)
  }, [])
  const settled = shown && loading === 0

  useEffect(() => {
    const el = section.current
    if (!settled || !el || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => sectionHeights.set(layer.id, el.offsetHeight))
    observer.observe(el)
    return () => observer.disconnect()
  }, [settled, layer.id])

  return (
    <section
      ref={section}
      style={settled ? undefined : { minHeight: sectionHeights.get(layer.id) ?? UNMEASURED_HEIGHT }}
    >
      <h3>{layer.name}</h3>
      {shown ? (
        <SectionLoading.Provider value={reportLoading}>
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
            <Suspense fallback={<LoadingLines />}>
              <Panel place={place} year={year} />
            </Suspense>
          </ErrorBoundary>
        </SectionLoading.Provider>
      ) : (
        <Skeleton lines={3} />
      )}
    </section>
  )
})
