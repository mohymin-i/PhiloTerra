import { QueryStatus } from '../../components/ui'
import { loadVolcanoes, volcanoesNear } from '../../data/earth'
import { formatDistance } from '../../lib/units'
import { useAppStore } from '../../state/store'
import { useQuery } from '../../lib/useQuery'
import { nowYear } from '../../time/time'
import { eruptionText } from './eruptionText'
import type { PanelProps } from '../types'

export function VolcanoesPanel({ place, year }: PanelProps) {
  const query = useQuery('volcanoes', loadVolcanoes)
  const units = useAppStore((s) => s.units)
  const present = Math.floor(year) >= Math.floor(nowYear())
  return (
    <QueryStatus query={query} empty="">
      {(all) => {
        const near = volcanoesNear(all, place.lat, place.lon)
        if (near.length === 0) {
          return (
            <p className="muted small">
              No volcanoes active in the last 12,000 years within {formatDistance(150, units)}.
            </p>
          )
        }
        const [first, ...rest] = near
        return (
          <>
            <p>
              <strong>{first.name}</strong>{' '}
              <span className="muted small">
                {first.type && `${first.type}, `}
                {formatDistance(first.distanceKm, units)} away ·{' '}
                {eruptionText(first, year, present)}
              </span>
            </p>
            {first.summary && <p className="small">{first.summary}</p>}
            {rest.length > 0 && (
              <p className="muted small">
                Also nearby:{' '}
                {rest
                  .slice(0, 5)
                  .map((v) => `${v.name} (${formatDistance(v.distanceKm, units)})`)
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
