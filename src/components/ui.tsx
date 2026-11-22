import type { ReactNode } from 'react'
import { FetchError } from '../lib/fetcher'
import type { QueryResult } from '../lib/useQuery'

/** Loading / error / empty states for a panel section. */
export function QueryStatus<T>({
  query,
  isEmpty,
  empty,
  children,
}: {
  query: QueryResult<T>
  isEmpty?: (data: T) => boolean
  empty: ReactNode
  children: (data: T) => ReactNode
}) {
  if (query.loading) return <p className="muted small">Loading…</p>
  if (query.error) {
    const limited = query.error instanceof FetchError && query.error.status === 429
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
  if (isEmpty?.(query.data)) return <p className="muted small">{empty}</p>
  return <>{children(query.data)}</>
}

export function ExternalLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  )
}

/** Two-option toggle, e.g. "Around 1492" / "All time". */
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
  return (
    <div className="toggle" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} aria-pressed={value === o.value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}
