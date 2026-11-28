import { AroundList } from '../../components/AroundList'
import { ExternalLink } from '../../components/ui'
import { lifespan, peopleAround, peopleNear, type NearbyPerson } from '../../data/history'
import { coordKey } from '../../lib/geo'
import { useQuery } from '../../lib/useQuery'
import { wikidataArticleUrl } from '../../lib/wiki'
import type { PanelProps } from '../types'

function relation(p: NearbyPerson): string {
  if (p.bornHere && p.diedHere) return 'born and died here'
  return p.bornHere ? 'born here' : 'died here'
}

export function PeoplePanel({ place, year }: PanelProps) {
  const query = useQuery(`people:${coordKey(place, 2)}`, () => peopleNear(place.lat, place.lon))
  return (
    <AroundList
      query={query}
      year={year}
      label="Which people"
      around={peopleAround}
      none="No notable people recorded near here."
      noneNow="No notable people born or died near here around this time"
    >
      {(p) => (
        <>
          <ExternalLink href={wikidataArticleUrl(p.id)}>{p.name}</ExternalLink>
          <p className="muted small">
            {lifespan(p)} · {relation(p)}
          </p>
        </>
      )}
    </AroundList>
  )
}
