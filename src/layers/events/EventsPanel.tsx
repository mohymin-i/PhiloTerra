import { AroundList } from '../../components/AroundList'
import { ExternalLink } from '../../components/ui'
import { eventsAround, eventsNear, type HistoryEvent } from '../../data/history'
import { distanceKm } from '../../lib/geo'
import { formatDistance } from '../../lib/units'
import { useAppStore } from '../../state/store'
import { useQuery } from '../../lib/useQuery'
import { wikidataArticleUrl } from '../../lib/wiki'
import { formatCalendarYear } from '../../time/time'
import type { PanelProps } from '../types'

function describe(e: HistoryEvent): string {
  const y = formatCalendarYear(e.year)
  return e.kind === 'founded' ? `founded/built ${y}` : y
}

/** Around a year, in date order (all time stays most notable first). */
const inDateOrder = (all: HistoryEvent[], year: number) =>
  eventsAround(all, year).sort((a, b) => a.year - b.year)

export function EventsPanel({ place, year }: PanelProps) {
  const units = useAppStore((s) => s.units)
  const query = useQuery(`events:${place.lat},${place.lon}`, () => eventsNear(place.lat, place.lon))
  return (
    <AroundList
      query={query}
      year={year}
      label="Which events"
      around={inDateOrder}
      none="No dated events or places recorded near here."
      noneNow="Nothing recorded near here around this time"
    >
      {(e) => (
        <>
          <ExternalLink href={wikidataArticleUrl(e.id)}>{e.name}</ExternalLink>
          <p className="muted small">
            {describe(e)} · {formatDistance(distanceKm(place.lat, place.lon, e.lat, e.lon), units)}
          </p>
        </>
      )}
    </AroundList>
  )
}
