import { ExternalLink, QueryStatus } from '../../components/ui'
import { strongestQuakesNear } from '../../data/earth'
import { coordKey, distanceKm, formatDistance } from '../../lib/geo'
import { useQuery } from '../../lib/useQuery'
import type { PanelProps } from '../types'

export function EarthquakesPanel({ place }: PanelProps) {
  const key = `quakes-near:${coordKey(place, 1)}`
  const query = useQuery(key, () => strongestQuakesNear(place.lat, place.lon))
  return (
    <QueryStatus
      query={query}
      isEmpty={(q) => q.length === 0}
      empty="No earthquakes of magnitude 5 or more within 300 km since 1900."
    >
      {(quakes) => (
        <>
          <p className="muted small">Strongest within 300 km since 1900:</p>
          <ul className="item-list">
            {quakes.map((q) => (
              <li key={q.id}>
                <ExternalLink href={q.url}>
                  M{q.mag.toFixed(1)} · {new Date(q.time).getUTCFullYear()}
                </ExternalLink>
                <p className="muted small">
                  {q.place && `${q.place} · `}
                  {formatDistance(distanceKm(place.lat, place.lon, q.lat, q.lon))} away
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
