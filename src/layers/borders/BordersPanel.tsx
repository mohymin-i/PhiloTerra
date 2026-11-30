import { ExternalLink, QueryStatus } from '../../components/ui'
import { borderAt, snapshotYear } from '../../data/borders'
import { searchUrl } from '../../lib/wiki'
import { formatCalendarYear } from '../../time/time'
import type { PanelProps } from '../types'
import { useBorders } from './useBorders'

/** The dataset's BORDERPRECISION codes. */
const PRECISION: Record<number, string> = {
  1: 'approximate borders',
  2: 'moderately precise borders',
  3: 'precise borders',
}

export function BordersPanel({ place, year }: PanelProps) {
  const { snapshot, ...query } = useBorders(year)
  if (!snapshot) return <p className="muted small">No border maps this far back.</p>
  const mapYear = formatCalendarYear(snapshotYear(snapshot))
  return (
    <QueryStatus query={query} empty="">
      {(borders) => {
        const p = borderAt(borders.areas, place.lat, place.lon)?.properties
        const name = p?.NAME
        const ruler = p?.SUBJECTO && p.SUBJECTO !== name ? p.SUBJECTO : null
        const precision = p?.BORDERPRECISION ? PRECISION[p.BORDERPRECISION] : undefined
        return (
          <>
            <p>
              In {mapYear}, this place was{' '}
              {name ? (
                <>
                  in{' '}
                  <ExternalLink href={searchUrl(name)}>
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
              Map from the nearest snapshot ({mapYear}){precision && `, ${precision}`}. Source:
              historical-basemaps (GPL-3.0), with overlapping claims resolved so each place shows
              one polity.
            </p>
          </>
        )
      }}
    </QueryStatus>
  )
}
