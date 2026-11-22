import { useState } from 'react'
import { ExternalLink, QueryStatus, Toggle } from '../../components/ui'
import { eventAround, eventsNear, type HistoryEvent } from '../../data/history'
import { formatDistance, distanceKm } from '../../lib/geo'
import { useQuery } from '../../lib/useQuery'
import { wikidataArticleUrl } from '../../lib/wiki'
import { formatCalendarYear } from '../../time/time'
import type { PanelProps } from '../types'

const SHOWN = 25

function describe(e: HistoryEvent): string {
  const y = formatCalendarYear(e.year)
  return e.kind === 'founded' ? `founded/built ${y}` : y
}

export function EventsPanel({ place, year }: PanelProps) {
  const [scope, setScope] = useState<'time' | 'all'>('time')
  const key = `${place.lat.toFixed(2)},${place.lon.toFixed(2)}`
  const query = useQuery(key, () => eventsNear(place.lat, place.lon))

  return (
    <>
      <Toggle
        label="Which events"
        value={scope}
        onChange={setScope}
        options={[
          { value: 'time', label: `Around ${formatCalendarYear(year)}` },
          { value: 'all', label: 'All time' },
        ]}
      />
      <QueryStatus query={query} empty="No dated events or places recorded near here.">
        {(events) => {
          const list =
            scope === 'all'
              ? events
              : events.filter((e) => eventAround(e, year)).sort((a, b) => a.year - b.year)
          if (list.length === 0) {
            return (
              <p className="muted small">
                Nothing recorded near here around this time
                {events.length > 0 && ` (${events.length} at other times)`}.
              </p>
            )
          }
          return (
            <ul className="item-list">
              {list.slice(0, SHOWN).map((e) => (
                <li key={e.id}>
                  <ExternalLink href={wikidataArticleUrl(e.id)}>{e.name}</ExternalLink>
                  <p className="muted small">
                    {describe(e)} · {formatDistance(distanceKm(place.lat, place.lon, e.lat, e.lon))}
                  </p>
                </li>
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
