import { QueryStatus } from '../../components/ui'
import { coordKey } from '../../lib/geo'
import { elevationAt, seaLevelAt } from '../../data/earth'
import { useQuery } from '../../lib/useQuery'
import { formatHeight, type Units } from '../../lib/units'
import { useAppStore } from '../../state/store'
import { formatCalendarYear, nowYear } from '../../time/time'
import type { PanelProps } from '../types'

/**
 * What the sea level of the time means for this spot. `height` is its height
 * above the sea of that time (negative: under water).
 */
function consequence(height: number, atSea: boolean, future: boolean, units: Units): string {
  if (height >= 0) {
    if (atSea) return ', so this seabed was dry land.'
    return `, so this spot ${future ? 'would be' : 'was'} ${formatHeight(height, units)} above the sea.`
  }
  if (atSea) return `, so it ${future ? 'stays' : 'was'} under the sea.`
  return `, so this spot ${future ? 'would be' : 'was'} under water.`
}

export function SeaLevelPanel({ place, year }: PanelProps) {
  const key = `elev:${coordKey(place, 4)}`
  const query = useQuery(key, () => elevationAt(place.lat, place.lon))
  const sea = seaLevelAt(year)
  const future = year > nowYear()
  const units = useAppStore((s) => s.units)

  return (
    <QueryStatus query={query} empty="">
      {({ metres: elev, atSea }) => {
        const changed = sea !== null && Math.abs(sea) >= 0.05
        return (
          <>
            <p>
              {atSea ? (
                <>
                  Under the sea today, about <strong>{formatHeight(elev, units)}</strong> deep.
                </>
              ) : (
                <>
                  {/* formatHeight drops the sign: "3.0 m below", not "−3.0 m below". */}
                  Elevation <strong>{formatHeight(elev, units)}</strong>
                  {elev < 0 ? ' below' : ' above'} sea level.
                </>
              )}
            </p>
            {changed && (
              <p>
                {future ? 'By' : 'Around'} {formatCalendarYear(year)}, sea level{' '}
                {future ? 'is projected to be' : 'was'} about{' '}
                <strong>
                  {formatHeight(sea, units)} {sea < 0 ? 'lower' : 'higher'}
                </strong>{' '}
                than today{consequence(elev - sea, atSea, future, units)}
              </p>
            )}
            <p className="muted small">
              Global average sea level (simplified post-glacial curve; future values are IPCC AR6
              medians for intermediate emissions). Local land movement is not included. Elevation:
              Copernicus DEM via Open-Meteo (a surface model: in towns and forests it can include
              buildings and trees); sea depth: NOAA ETOPO1 (coarse).
            </p>
          </>
        )
      }}
    </QueryStatus>
  )
}
