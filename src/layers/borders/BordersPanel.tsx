import { ExternalLink, QueryStatus } from '../../components/ui'
import { borderAt, snapshotYear } from '../../data/borders'
import { WIKI_LANG } from '../../lib/wiki'
import { formatCalendarYear } from '../../time/time'
import type { PanelProps } from '../types'
import { useBorders } from './useBorders'

const PRECISION = ['', 'approximate borders', 'moderately precise borders', 'precise borders']

export function BordersPanel({ place, year }: PanelProps) {
  const { snapshot, ...query } = useBorders(year)
  if (!snapshot) return <p className="muted small">No border maps this far back.</p>
  return (
    <QueryStatus query={query} empty="">
      {(borders) => {
        const f = borderAt(borders, place.lat, place.lon)
        const name = f?.properties.NAME
        const p = f?.properties
        const ruler = p?.SUBJECTO && p.SUBJECTO !== name ? p.SUBJECTO : null
        return (
          <>
            <p>
              In {formatCalendarYear(snapshotYear(snapshot))}, this place was{' '}
              {name ? (
                <>
                  in{' '}
                  <ExternalLink
                    href={`https://${WIKI_LANG}.wikipedia.org/wiki/Special:Search?search=${encodeURIComponent(name)}`}
                  >
                    <strong>{name}</strong>
                  </ExternalLink>
                  {ruler && <> (under {ruler})</>}
                </>
              ) : (
                'outside any mapped state'
              )}
              .
            </p>
            <p className="muted small">
              Map from the nearest snapshot ({formatCalendarYear(snapshotYear(snapshot))})
              {p?.BORDERPRECISION ? `, ${PRECISION[p.BORDERPRECISION] ?? ''}` : ''}. Source:
              historical-basemaps (GPL-3.0).
            </p>
          </>
        )
      }}
    </QueryStatus>
  )
}
