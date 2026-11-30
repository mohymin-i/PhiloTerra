import { ExternalLink, QueryStatus } from '../../components/ui'
import { coordKey } from '../../lib/geo'
import { formatDistance } from '../../lib/units'
import { useAppStore } from '../../state/store'
import { useQuery } from '../../lib/useQuery'
import { nearbyPhotos } from '../../lib/wiki'
import type { PanelProps } from '../types'

export function PhotosPanel({ place }: PanelProps) {
  const key = `photos:${coordKey(place, 3)}`
  const query = useQuery(key, () => nearbyPhotos(place.lat, place.lon))
  const units = useAppStore((s) => s.units)
  return (
    <QueryStatus
      query={query}
      isEmpty={(p) => p.length === 0}
      empty={`No photos within ${formatDistance(2, units)}.`}
    >
      {(photos) => (
        <>
          <ul className="photo-grid">
            {photos.map((p) => (
              <li key={p.pageUrl}>
                <ExternalLink href={p.pageUrl}>
                  <img
                    src={p.thumbUrl}
                    alt={p.title}
                    loading="lazy"
                    width={p.width}
                    height={p.height}
                  />
                </ExternalLink>
                <p className="photo-credit">
                  {[p.artist, p.license].filter(Boolean).join(' · ') || 'Wikimedia Commons'}
                </p>
              </li>
            ))}
          </ul>
          <p className="muted small">Photos from Wikimedia Commons. Tap a photo for its license.</p>
        </>
      )}
    </QueryStatus>
  )
}
