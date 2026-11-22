import { useState } from 'react'
import { ExternalLink, QueryStatus, Toggle } from '../../components/ui'
import { lifespan, peopleNear, personAround, type NearbyPerson } from '../../data/history'
import { useQuery } from '../../lib/useQuery'
import { wikidataArticleUrl } from '../../lib/wiki'
import { formatCalendarYear } from '../../time/time'
import type { PanelProps } from '../types'

const SHOWN = 25

function relation(p: NearbyPerson): string {
  if (p.bornHere && p.diedHere) return 'born and died here'
  return p.bornHere ? 'born here' : 'died here'
}

export function PeoplePanel({ place, year }: PanelProps) {
  const [scope, setScope] = useState<'time' | 'all'>('time')
  const key = `${place.lat.toFixed(2)},${place.lon.toFixed(2)}`
  const query = useQuery(key, () => peopleNear(place.lat, place.lon))

  return (
    <>
      <Toggle
        label="Which people"
        value={scope}
        onChange={setScope}
        options={[
          { value: 'time', label: `Around ${formatCalendarYear(year)}` },
          { value: 'all', label: 'All time' },
        ]}
      />
      <QueryStatus query={query} empty="No notable people recorded near here.">
        {(people) => {
          const list = scope === 'all' ? people : people.filter((p) => personAround(p, year))
          if (list.length === 0) {
            return (
              <p className="muted small">
                No notable people born or died near here around this time
                {people.length > 0 && ` (${people.length} at other times)`}.
              </p>
            )
          }
          return (
            <ul className="item-list">
              {list.slice(0, SHOWN).map((p) => (
                <li key={p.id}>
                  <ExternalLink href={wikidataArticleUrl(p.id)}>{p.name}</ExternalLink>
                  <p className="muted small">
                    {lifespan(p)} · {relation(p)}
                  </p>
                </li>
              ))}
              {list.length > SHOWN && (
                <li className="muted small">and {list.length - SHOWN} more</li>
              )}
            </ul>
          )
        }}
      </QueryStatus>
    </>
  )
}
