import { ExternalLink, QueryStatus } from '../../components/ui'
import { strongestQuakesNear } from '../../data/earth'
import { coordKey, distanceKm } from '../../lib/geo'
import { formatDistance } from '../../lib/units'
import { useAppStore } from '../../state/store'
import { useQuery } from '../../lib/useQuery'
import type { PanelProps } from '../types'

export function EarthquakesPanel({ place }: PanelProps) {
  const key = `quakes-near:${coordKey(place, 2)}`
  const query = useQuery(key, () => strongestQuakesNear(place.lat, place.lon))
  const units = useAppStore((s) => s.units)
  const radius = formatDistance(300, units)
  return (
    <QueryStatus
      query={query}
      isEmpty={(q) => q.length === 0}
      empty={`No earthquakes of magnitude 5 or more on record within ${radius} since 1900.`}
    >
      {(quakes) => (
        <>
          <p className="muted small">
            Strongest on record within {radius} since 1900 (older lists miss smaller ones):
          </p>
          <ul className="item-list">
            {quakes.map((q) => (
              <li key={q.id}>
                <ExternalLink href={q.url}>
                  M{q.mag.toFixed(1)} · {new Date(q.time).getUTCFullYear()}
                </ExternalLink>
                <p className="muted small">
                  {q.place && `${q.place} · `}
                  {formatDistance(distanceKm(place.lat, place.lon, q.lat, q.lon), units)} away
                </p>
              </li>
            ))}
          </ul>
          <p className="muted small">Data: USGS Earthquake Hazards Program.</p>
        </>
      )}
    </QueryStatus>
  )
}
