import { QueryStatus } from '../../components/ui'
import { loadVolcanoes, volcanoesNear } from '../../data/earth'
import { formatDistance } from '../../lib/geo'
import { useQuery } from '../../lib/useQuery'
import { formatCalendarYear } from '../../time/time'
import type { PanelProps } from '../types'

export function VolcanoesPanel({ place }: PanelProps) {
  const query = useQuery('volcanoes', loadVolcanoes)
  return (
    <QueryStatus query={query} empty="">
      {(all) => {
        const near = volcanoesNear(all, place.lat, place.lon)
        if (near.length === 0) {
          return (
            <p className="muted small">
              No volcanoes active in the last 12,000 years within 150 km.
            </p>
          )
        }
        const [first, ...rest] = near
        return (
          <>
            <p>
              <strong>{first.name}</strong>{' '}
              <span className="muted small">
                {first.type}, {formatDistance(first.distanceKm)} away · last eruption{' '}
                {first.lastEruption === null ? 'unknown' : formatCalendarYear(first.lastEruption)}
              </span>
            </p>
            <p className="small">{first.summary}</p>
            {rest.length > 0 && (
              <p className="muted small">
                Also nearby:{' '}
                {rest
                  .slice(0, 5)
                  .map((v) => `${v.name} (${formatDistance(v.distanceKm)})`)
                  .join(', ')}
              </p>
            )}
            <p className="muted small">Smithsonian Global Volcanism Program.</p>
          </>
        )
      }}
    </QueryStatus>
  )
}
