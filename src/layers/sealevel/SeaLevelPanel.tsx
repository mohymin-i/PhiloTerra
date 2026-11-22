import { QueryStatus } from '../../components/ui'
import { elevationAt, seaLevelAt } from '../../data/earth'
import { useQuery } from '../../lib/useQuery'
import { formatCalendarYear, nowYear } from '../../time/time'
import type { PanelProps } from '../types'

function metres(m: number): string {
  const a = Math.abs(m)
  return `${a < 10 ? a.toFixed(1) : Math.round(a).toLocaleString()} m`
}

export function SeaLevelPanel({ place, year }: PanelProps) {
  const key = `elev:${place.lat.toFixed(3)},${place.lon.toFixed(3)}`
  const query = useQuery(key, () => elevationAt(place.lat, place.lon))
  const sea = seaLevelAt(year)
  const future = year > nowYear()

  return (
    <QueryStatus query={query} empty="">
      {({ metres: elev, atSea }) => {
        const then = sea === null ? null : elev - sea
        const changed = sea !== null && Math.abs(sea) >= 0.05
        return (
          <>
            <p>
              {atSea ? (
                <>
                  Under the sea today, about <strong>{metres(elev)}</strong> deep.
                </>
              ) : (
                <>
                  Elevation{' '}
                  <strong>
                    {elev < 0 ? '−' : ''}
                    {metres(elev)}
                  </strong>
                  {elev < 0 ? ' below' : ' above'} sea level.
                </>
              )}
            </p>
            {changed && then !== null && (
              <p>
                {future ? 'By' : 'Around'} {formatCalendarYear(year)}, sea level{' '}
                {future ? 'is projected to be' : 'was'} about{' '}
                <strong>
                  {metres(sea)} {sea < 0 ? 'lower' : 'higher'}
                </strong>{' '}
                than today
                {then >= 0
                  ? atSea
                    ? ', so this seabed was dry land.'
                    : `, so this spot ${future ? 'would be' : 'was'} ${metres(then)} above the sea.`
                  : atSea
                    ? `, so it ${future ? 'stays' : 'was'} under the sea.`
                    : `, so this spot ${future ? 'would be' : 'was'} under water.`}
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
