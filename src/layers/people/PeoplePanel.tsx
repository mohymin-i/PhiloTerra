import { AroundList } from '../../components/AroundList'
import { SaveArticleButton } from '../../components/SaveArticleButton'
import { ExternalLink } from '../../components/ui'
import { wikidataArticleId } from '../../account/records'
import { lifespan, peopleAround, peopleNear, type NearbyPerson } from '../../data/history'
import { useQuery } from '../../lib/useQuery'
import { wikidataArticleUrl } from '../../lib/wiki'
import type { PanelProps } from '../types'

function relation(p: NearbyPerson): string {
  if (p.bornHere && p.diedHere) return 'born and died here'
  return p.bornHere ? 'born here' : 'died here'
}

export function PeoplePanel({ place, year }: PanelProps) {
  const query = useQuery(`people:${place.lat},${place.lon}`, () => peopleNear(place.lat, place.lon))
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
        <div className="item">
          <div className="item-text">
            <ExternalLink href={wikidataArticleUrl(p.id)}>{p.name}</ExternalLink>
            <p className="muted small">
              {lifespan(p)} · {relation(p)}
            </p>
          </div>
          <SaveArticleButton
            article={{
              id: wikidataArticleId(p.id),
              title: p.name,
              url: wikidataArticleUrl(p.id),
              // "born here" belongs to the place, which is kept beside it.
              description: lifespan(p),
              thumbnail: null,
            }}
          />
        </div>
      )}
    </AroundList>
  )
}
