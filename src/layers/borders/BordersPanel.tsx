import { Fragment } from 'react'
import { ExternalLink, QueryStatus } from '../../components/ui'
import { borderAt } from '../../data/borders'
import { articleUrl, searchUrl } from '../../lib/wiki'
import { formatCalendarYear, formatYear, timeStep } from '../../time/time'
import type { PanelProps } from '../types'
import { BEFORE_BORDERS, useBorders } from './useBorders'

const CLIOPATRIA = 'https://github.com/Seshat-Global-History-Databank/cliopatria'

/** A polity's name, linked to its Wikipedia article (or a search, where Cliopatria gives none). */
function PolityLink({ name, wiki }: { name: string; wiki: string | null }) {
  return <ExternalLink href={wiki ? articleUrl(wiki) : searchUrl(name)}>{name}</ExternalLink>
}

/** The years a span touches, "480–522"; it ends just before `until`. */
function yearRange([from, until]: [number, number]): string {
  const [first, last] = [formatCalendarYear(from), formatCalendarYear(Math.ceil(until) - 1)]
  return first === last ? first : `${first}–${last}`
}

export function BordersPanel({ place, year }: PanelProps) {
  const { period, ...query } = useBorders(year)
  if (period === null) return <p className="muted small">{BEFORE_BORDERS}</p>
  return (
    <QueryStatus query={query} empty="">
      {(borders) => {
        const p = borderAt(borders, place.lat, place.lon)?.properties
        return (
          <>
            <p>
              {timeStep(year) === 'day' ? 'On' : 'In'} {formatYear(year)}, this place was{' '}
              {p ? (
                <>
                  in{' '}
                  <strong>
                    <PolityLink name={p.NAME} wiki={p.WIKI} />
                  </strong>
                  {p.PARTOF && (
                    <>
                      , part of{' '}
                      {p.PARTOF.map((g, i) => (
                        <Fragment key={g.name}>
                          {i > 0 && (i === p.PARTOF!.length - 1 ? ' and ' : ', ')}
                          <PolityLink name={g.name} wiki={g.wiki} />
                        </Fragment>
                      ))}
                    </>
                  )}
                </>
              ) : (
                'outside any mapped state'
              )}
              .
            </p>
            {p?.TIES && <p className="small">{p.TIES.map((tie) => `${tie}.`).join(' ')}</p>}
            <p className="muted small">
              {p && (
                <>Borders as mapped for {yearRange(p.SPAN)}, traced from historical atlases. </>
              )}
              Source: <ExternalLink href={CLIOPATRIA}>Cliopatria</ExternalLink>, Seshat Global
              History Databank (CC BY 4.0), with some names and dates corrected.
            </p>
          </>
        )
      }}
    </QueryStatus>
  )
}
