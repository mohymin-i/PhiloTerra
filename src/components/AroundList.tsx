import { useState, type ReactNode } from 'react'
import type { QueryResult } from '../lib/useQuery'
import { formatCalendarYear } from '../time/time'
import { QueryStatus, Toggle } from './ui'

const SHOWN = 25

/**
 * A place's dated records (people, events) with an "Around <year>" /
 * "All time" toggle, showing the first 25 of whichever is picked.
 */
export function AroundList<T extends { id: number }>({
  query,
  year,
  label,
  around,
  none,
  noneNow,
  children,
}: {
  query: QueryResult<T[]>
  year: number
  /** Accessible name of the toggle, e.g. "Which people". */
  label: string
  /** The records around a year, in the order to show them. */
  around: (all: T[], year: number) => T[]
  /** Shown when there are no records here at all. */
  none: string
  /** Shown when there are records, but none around this year. */
  noneNow: string
  /** One record's list item content. */
  children: (item: T) => ReactNode
}) {
  const [scope, setScope] = useState<'time' | 'all'>('time')
  return (
    <>
      <Toggle
        label={label}
        value={scope}
        onChange={setScope}
        options={[
          { value: 'time', label: `Around ${formatCalendarYear(year)}` },
          { value: 'all', label: 'All time' },
        ]}
      />
      <QueryStatus query={query} isEmpty={(all) => all.length === 0} empty={none}>
        {(all) => {
          const list = scope === 'all' ? all : around(all, year)
          if (list.length === 0) {
            return (
              <p className="muted small">
                {noneNow} ({all.length} at other times).
              </p>
            )
          }
          return (
            <ul className="item-list">
              {list.slice(0, SHOWN).map((x) => (
                <li key={x.id}>{children(x)}</li>
              ))}
              {list.length > SHOWN && (
                <li className="muted small">and {list.length - SHOWN} more</li>
              )}
            </ul>
          )
        }}
      </QueryStatus>
    </>
  )
}
