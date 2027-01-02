import { AroundList } from '../../components/AroundList'
import { SaveArticleButton } from '../../components/SaveArticleButton'
import { ExternalLink } from '../../components/ui'
import { wikidataArticleId } from '../../account/records'
import {
  byDate,
  eventsAround,
  eventsNear,
  formatHistoricDate,
  type HistoryEvent,
} from '../../data/history'
import { distanceKm } from '../../lib/geo'
import { formatDistance } from '../../lib/units'
import { useAppStore } from '../../state/store'
import { useQuery } from '../../lib/useQuery'
import { wikidataArticleUrl } from '../../lib/wiki'
import type { PanelProps } from '../types'

function describe(e: HistoryEvent): string {
  const date = formatHistoricDate(e.date)
  return e.kind === 'founded' ? `dates from ${date}` : date
}

/** Around a year, in date order, rough dates last (all time stays most notable first). */
const inDateOrder = (all: HistoryEvent[], year: number) =>
  eventsAround(all, year).sort(byDate(year))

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
        <div className="item">
          <div className="item-text">
            <ExternalLink href={wikidataArticleUrl(e.id)}>{e.name}</ExternalLink>
            <p className="muted small">
              {describe(e)} ·{' '}
              {formatDistance(distanceKm(place.lat, place.lon, e.lat, e.lon), units)}
            </p>
          </div>
          <SaveArticleButton
            article={{
              id: wikidataArticleId(e.id),
              title: e.name,
              url: wikidataArticleUrl(e.id),
              description: describe(e),
              thumbnail: null,
            }}
          />
        </div>
      )}
    </AroundList>
  )
}
