import { Fragment } from 'react'
import { ExternalLink, QueryStatus } from '../../components/ui'
import { formatDistance } from '../../lib/units'
import { useAppStore } from '../../state/store'
import type { NatureTopic } from '../../lib/wiki'
import type { Place } from '../../state/store'
import type { PanelProps } from '../types'
import { useNatureLinks } from './useNatureLinks'
import { useNearbyArticles } from './useNearbyArticles'

const TOPICS: { topic: NatureTopic; label: string }[] = [
  { topic: 'geology', label: 'Geology' },
  { topic: 'flora', label: 'Flora' },
  { topic: 'fauna', label: 'Fauna' },
]

export function WikipediaPanel({ place }: PanelProps) {
  const query = useNearbyArticles(place)
  const units = useAppStore((s) => s.units)
  return (
    <>
      <h4>Land and wildlife</h4>
      <NatureLinks place={place} />
      <h4>Nearby</h4>
      <QueryStatus
        query={query}
        isEmpty={(a) => a.length === 0}
        empty={`No Wikipedia articles within ${formatDistance(10, units)}.`}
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
                    {/* Coordinates closer than this are the same spot (a search lands on its article). */}
                    {a.distanceKm < 0.05 ? 'Here' : `${formatDistance(a.distanceKm, units)} away`}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </QueryStatus>
    </>
  )
}

/** Geology, flora and fauna articles for the city, region and country, most specific first. */
function NatureLinks({ place }: { place: Place }) {
  const query = useNatureLinks(place)
  return (
    <QueryStatus
      query={query}
      isEmpty={(links) => links.length === 0}
      empty="No Wikipedia articles on this area's geology, flora or fauna."
    >
      {(links) => (
        <dl className="facts">
          {TOPICS.map(({ topic, label }) => {
            const own = links.filter((l) => l.topic === topic)
            if (own.length === 0) return null
            return (
              <Fragment key={topic}>
                <dt>{label}</dt>
                <dd>
                  {own.map((l, i) => (
                    <Fragment key={l.url}>
                      {i > 0 && ' · '}
                      <ExternalLink href={l.url}>{l.label}</ExternalLink>
                    </Fragment>
                  ))}
                </dd>
              </Fragment>
            )
          })}
        </dl>
      )}
    </QueryStatus>
  )
}
