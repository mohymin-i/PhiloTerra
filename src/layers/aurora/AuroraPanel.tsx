import { QueryStatus } from '../../components/ui'
import { auroraOutlook, loadAurora } from '../../sky/aurora'
import { useQuery } from '../../lib/useQuery'
import { useAppStore } from '../../state/store'
import { formatClock } from '../../time/time'
import type { PanelProps } from '../types'

function describe(p: number): string {
  if (p >= 50) return 'very likely'
  if (p >= 20) return 'possible'
  if (p >= 5) return 'unlikely'
  return 'very unlikely'
}

export function AuroraPanel({ place }: PanelProps) {
  const query = useQuery('aurora', loadAurora)
  const clock = useAppStore((s) => s.clock)
  return (
    <QueryStatus query={query} empty="">
      {(grid) => {
        const { overhead, horizon } = auroraOutlook(grid, place.lat, place.lon)
        const at = new Date(grid.forecastTime)
        // Leave the time out if NOAA ever sends one we can't read.
        const time = Number.isNaN(at.getTime())
          ? null
          : formatClock(at.getUTCHours() * 60 + at.getUTCMinutes(), clock)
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
              NOAA SWPC OVATION forecast{time && ` for ${time} UTC`}. Aurora needs a dark, clear
              sky.
            </p>
          </>
        )
      }}
    </QueryStatus>
  )
}
