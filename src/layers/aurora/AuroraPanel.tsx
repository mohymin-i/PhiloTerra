import { QueryStatus } from '../../components/ui'
import { auroraOutlook, loadAurora } from '../../sky/aurora'
import { useQuery } from '../../lib/useQuery'
import type { PanelProps } from '../types'

function describe(p: number): string {
  if (p >= 50) return 'very likely'
  if (p >= 20) return 'possible'
  if (p >= 5) return 'unlikely'
  return 'very unlikely'
}

export function AuroraPanel({ place }: PanelProps) {
  const query = useQuery('aurora', loadAurora)
  return (
    <QueryStatus query={query} empty="">
      {(grid) => {
        const { overhead, horizon } = auroraOutlook(grid, place.lat, place.lon)
        const time = new Date(grid.forecastTime).toISOString().slice(11, 16)
        return (
          <>
            <p>
              Overhead: <strong>{overhead}%</strong> ({describe(overhead)})
              {horizon > overhead && (
                <>
                  {' '}
                  · low on the {place.lat >= 0 ? 'northern' : 'southern'} horizon:{' '}
                  <strong>{horizon}%</strong>
                </>
              )}
            </p>
            <p className="muted small">
              NOAA SWPC OVATION forecast for {time} UTC. Aurora needs a dark, clear sky.
            </p>
          </>
        )
      }}
    </QueryStatus>
  )
}
