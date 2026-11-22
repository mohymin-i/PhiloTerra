import { ExternalLink, QueryStatus } from '../../components/ui'
import { formatDistance } from '../../lib/geo'
import type { PanelProps } from '../types'
import { useNearbyArticles } from './useNearbyArticles'

export function WikipediaPanel({ place }: PanelProps) {
  const query = useNearbyArticles(place)
  return (
    <QueryStatus
      query={query}
      isEmpty={(a) => a.length === 0}
      empty="No Wikipedia articles within 10 km."
    >
      {(articles) => (
        <ul className="item-list">
          {articles.slice(0, 15).map((a) => (
            <li key={a.pageId} className="item">
              {a.thumbnail ? (
                <img src={a.thumbnail} alt="" loading="lazy" className="item-thumb" />
              ) : (
                <div className="item-thumb" />
              )}
              <div>
                <ExternalLink href={a.url}>{a.title}</ExternalLink>
                <p className="muted small">
                  {a.description && `${a.description} · `}
                  {formatDistance(a.distanceKm)}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </QueryStatus>
  )
}
