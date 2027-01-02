import { MoreList } from '../../components/MoreList'
import { ExternalLink, QueryStatus } from '../../components/ui'
import {
  datedWindow,
  findName,
  formatSpan,
  loadDatedSites,
  loadEarlySites,
  sitesNear,
  spansMoment,
  yearsBefore1950,
} from '../../data/prehistory'
import { FARMING_FROM, farmingAt, farmingText, loadFarming } from '../../data/farming'
import { formatDistance } from '../../lib/units'
import { useQuery } from '../../lib/useQuery'
import { useAppStore } from '../../state/store'
import type { PanelProps } from '../types'

/** Sites are few and far between: "near" is a few days' walk. */
const NEAR_KM = 200
const SHOWN = 8

export function PrehistoryPanel({ place, year }: PanelProps) {
  const units = useAppStore((s) => s.units)
  const bp = yearsBefore1950(year)
  const sites = useQuery('prehistory:sites', loadEarlySites)
  const dated = useQuery('prehistory:dated', loadDatedSites)
  const farming = useQuery(year >= FARMING_FROM ? 'prehistory:farming' : null, loadFarming)
  const within = formatDistance(NEAR_KM, units)

  return (
    <>
      <QueryStatus query={sites} empty="">
        {(all) => {
          const near = sitesNear(all, place.lat, place.lon, NEAR_KM)
            .map((s) => ({ ...s, finds: s.finds.filter((f) => spansMoment(f, bp)) }))
            .filter((s) => s.finds.length > 0)
          if (near.length === 0) {
            return (
              <p className="muted small">
                No fossils or stone tools of this time in the database within {within}. People may
                still have been here: few places have been dug.
              </p>
            )
          }
          return (
            <MoreList
              key={`${place.lat},${place.lon},${year}`}
              items={near}
              first={SHOWN}
              itemKey={(s) => `${s.name},${s.lat}`}
            >
              {(s) => (
                <>
                  {s.doi ? (
                    <ExternalLink href={`https://doi.org/${s.doi}`}>{s.name}</ExternalLink>
                  ) : (
                    <strong>{s.name}</strong>
                  )}{' '}
                  <span className="muted small">{formatDistance(s.distanceKm, units)} away</span>
                  {s.finds.map((f) => (
                    <div key={`${findName(f)},${f.from}`} className="muted small">
                      {findName(f)} · {formatSpan(f)}
                      {s.debated && ' (debated)'}
                    </div>
                  ))}
                </>
              )}
            </MoreList>
          )
        }}
      </QueryStatus>
      <QueryStatus query={dated} empty="">
        {(all) => {
          // Radiocarbon reaches back about 50,000 years.
          if (bp > 50_000) return null
          const window = datedWindow(bp)
          const count = sitesNear(all, place.lat, place.lon, NEAR_KM).filter((s) =>
            s.spans.some(([from, to]) => to <= bp + window && from >= bp - window),
          ).length
          return (
            <p className="small">
              {count === 0
                ? `No radiocarbon dates from around this time within ${within}.`
                : `${count} ${count === 1 ? 'site' : 'sites'} with radiocarbon dates from around this time within ${within}.`}
            </p>
          )
        }}
      </QueryStatus>
      {year >= FARMING_FROM && (
        <QueryStatus query={farming} empty="">
          {(map) => {
            const area = farmingAt(map, place.lat, place.lon)
            return area && <p className="small">{farmingText(area, year)}</p>
          }}
        </QueryStatus>
      )}
      <p className="muted small">
        Sources:{' '}
        <ExternalLink href="https://doi.org/10.1371/journal.pone.0289513">ROAD</ExternalLink> (CC
        BY-SA 4.0), which covers Africa and Eurasia, with early sites of the Americas and Australia
        from their papers, and{' '}
        <ExternalLink href="https://doi.org/10.1038/s41597-022-01118-7">p3k14c</ExternalLink>, whose
        places in the US and Canada are given by county.
        {year >= FARMING_FROM && (
          <>
            {' '}
            Farming is traced from{' '}
            <ExternalLink href="https://doi.org/10.5281/zenodo.25379054">
              Gronenborn, Horejs et al.’s map
            </ExternalLink>{' '}
            (CC BY 4.0) of western Eurasia; it also began in other parts of the world.
          </>
        )}
      </p>
    </>
  )
}
