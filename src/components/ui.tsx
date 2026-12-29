import {
  Fragment,
  useEffect,
  useRef,
  useState,
  type InputHTMLAttributes,
  type ReactNode,
} from 'react'
import { FetchError } from '../lib/fetcher'
import { useGlide } from '../lib/useGlide'
import type { QueryResult } from '../lib/useQuery'
import { useReportLoading } from './sectionLoading'

/** A rate-limited free service: retrying now would only fail again. */
const isRateLimited = (error: unknown) => error instanceof FetchError && error.status === 429

/**
 * Where a message that comes and goes is shown, read out by screen readers.
 * They can miss one that arrives together with its role="status", so this is
 * on the page first, empty (and taking no room), and what it says a moment
 * later.
 */
export function StatusSlot({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false)
  // Drawn twice on purpose: the place, then the message.
  // oxlint-disable-next-line react/set-state-in-effect
  useEffect(() => setReady(true), [])
  return (
    <div role="status" className="status-slot">
      {ready && children}
    </div>
  )
}

/**
 * Placeholder lines that shimmer where something is loading, read out as
 * "Loading…". What replaces them fades in over where they were (.handoff).
 */
export function Skeleton({ lines = 2, label = 'Loading…' }: { lines?: number; label?: string }) {
  return (
    <div className="skeleton">
      <span className="sr-only">{label}</span>
      {Array.from({ length: lines }, (_, i) => (
        <span key={i} className="skeleton-line" aria-hidden="true" />
      ))}
    </div>
  )
}

/**
 * Loading / error / empty states for a panel section: skeleton lines while
 * loading, which hand over to the content as it fades in.
 */
export function QueryStatus<T>({
  query,
  isEmpty,
  empty,
  skeleton = 2,
  children,
}: {
  query: QueryResult<T>
  isEmpty?: (data: T) => boolean
  /** What to say when `isEmpty`, perhaps depending on what was loaded. */
  empty: ReactNode | ((data: T) => ReactNode)
  /** How many skeleton lines stand in for it while it loads. */
  skeleton?: number
  children: (data: T) => ReactNode
}) {
  useReportLoading(query.loading)
  if (query.loading) return <Skeleton lines={skeleton} />
  if (query.error) {
    const limited = isRateLimited(query.error)
    return (
      <p className="muted small">
        {limited
          ? "This free data service's daily limit has been reached. Try again later."
          : "Couldn't load this right now."}
        {!limited && query.retry && (
          <>
            {' '}
            <button className="link-button" onClick={query.retry}>
              Try again
            </button>
          </>
        )}
      </p>
    )
  }
  if (query.data === undefined) return null
  if (isEmpty?.(query.data)) {
    return <p className="muted small">{typeof empty === 'function' ? empty(query.data) : empty}</p>
  }
  return <div className="handoff">{children(query.data)}</div>
}

/**
 * A map layer's status line, above the map: a failure notice with "Try
 * again" (a failed layer would otherwise just look empty), and optionally a
 * loading message.
 */
export function MapLayerStatus({
  query,
  what,
  loading,
}: {
  query: Pick<QueryResult<unknown>, 'loading' | 'error' | 'retry'>
  /** What failed to load, e.g. "earthquakes". */
  what: string
  /** Shown while loading; nothing is shown if omitted. */
  loading?: string
}) {
  if (query.error) {
    const limited = isRateLimited(query.error)
    return (
      <div className="map-status panel" role="alert">
        Couldn't load {what}
        {limited ? ': the service is busy. Try again later.' : '.'}
        {!limited && query.retry && (
          <>
            {' '}
            <button className="link-button" onClick={query.retry}>
              Try again
            </button>
          </>
        )}
      </div>
    )
  }
  if (!loading) return null
  return (
    <StatusSlot>{query.loading && <div className="map-status panel">{loading}</div>}</StatusSlot>
  )
}

/** Children joined with a separator, skipping empty ones (false, null, ''). */
export function Separated({ by, children }: { by: string; children: ReactNode[] }) {
  const items = children.filter((c) => c !== false && c !== null && c !== undefined && c !== '')
  return items.map((c, i) => (
    <Fragment key={i}>
      {i > 0 && by}
      {c}
    </Fragment>
  ))
}

export function ExternalLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  )
}

/**
 * A segmented control, e.g. "Around 1492" / "All time": the chosen option's
 * pill glides to the one pressed.
 */
export function Toggle<V extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: V
  options: { value: V; label: string }[]
  onChange: (v: V) => void
  label: string
}) {
  const track = useGlide<HTMLDivElement>(value)
  return (
    <div className="toggle" role="group" aria-label={label} ref={track}>
      {options.map((o) => (
        <button key={o.value} aria-pressed={value === o.value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

/**
 * An on/off switch: a checkbox that screen readers announce as a switch,
 * drawn as a pill whose knob slides across, squashing long and flat on the
 * way and rounding out as it lands (index.css).
 */
export function Switch({
  checked,
  onChange,
  ...rest
}: { checked: boolean; onChange: () => void } & Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'type' | 'role' | 'checked' | 'onChange'
>) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <input
      {...rest}
      ref={input}
      type="checkbox"
      role="switch"
      className="switch"
      checked={checked}
      onChange={() => {
        // Restarts the squash, even mid-way through the last one.
        const el = input.current
        if (el) {
          el.classList.remove('squash')
          void el.offsetWidth
          el.classList.add('squash')
        }
        onChange()
      }}
      onAnimationEnd={(e) => e.currentTarget.classList.remove('squash')}
    />
  )
}
