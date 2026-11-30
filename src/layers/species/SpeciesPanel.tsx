import { ExternalLink, QueryStatus } from '../../components/ui'
import { coordKey } from '../../lib/geo'
import { formatDistance } from '../../lib/units'
import { useAppStore } from '../../state/store'
import { speciesNear } from '../../data/earth'
import { useQuery } from '../../lib/useQuery'
import type { PanelProps } from '../types'

export function SpeciesPanel({ place }: PanelProps) {
  const key = `species:${coordKey(place, 2)}`
  const query = useQuery(key, () => speciesNear(place.lat, place.lon))
  const units = useAppStore((s) => s.units)
  const radius = formatDistance(10, units)
  return (
    <QueryStatus
      query={query}
      isEmpty={(s) => s.length === 0}
      empty={`No verified wildlife sightings within ${radius} yet.`}
    >
      {(species) => (
        <>
          <p className="muted small">Most-recorded species within {radius}:</p>
          <ul className="photo-grid">
            {species.map((s) => (
              <li key={s.id}>
                <ExternalLink href={s.url}>
                  {s.photo ? (
                    <img
                      src={s.photo}
                      alt={s.commonName ?? s.name}
                      loading="lazy"
                      title={s.photoCredit}
                    />
                  ) : (
                    <div className="photo-placeholder" />
                  )}
                </ExternalLink>
                <p className="photo-credit" title={s.name}>
                  {s.commonName ?? s.name}
                </p>
              </li>
            ))}
          </ul>
          <p className="muted small">
            Research-grade observations from iNaturalist. Photos are by iNaturalist users; tap a
            species for credits.
          </p>
        </>
      )}
    </QueryStatus>
  )
}
