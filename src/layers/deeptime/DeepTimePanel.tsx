import { QueryStatus } from '../../components/ui'
import { periodAt, snapMa } from '../../data/deepTime'
import { formatLatitude, formatLongitude } from '../../lib/geo'
import { yearToMa } from '../../time/time'
import type { PanelProps } from '../types'
import { usePaleoPosition } from './usePaleoPosition'

function climateZone(lat: number): string {
  const a = Math.abs(lat)
  if (a < 15) return 'in the tropics'
  if (a < 35) return 'in the subtropics'
  if (a < 60) return 'at mid-latitudes'
  return 'near the pole'
}

export function DeepTimePanel({ place, year }: PanelProps) {
  const ma = snapMa(yearToMa(year))
  // Use the snapped time throughout, so the period matches the reconstruction shown.
  const period = periodAt(ma)
  const query = usePaleoPosition(place, ma)
  return (
    <>
      {period && (
        <p>
          <strong>{period.name} period</strong>
          <span className="muted"> · {period.note}</span>
        </p>
      )}
      <QueryStatus
        query={query}
        isEmpty={(p) => p === null}
        empty="This spot isn't on a reconstructed plate at this time (it may be younger crust)."
      >
        {(p) => (
          <p>
            {ma} million years ago, the ground here was at{' '}
            <strong>
              {formatLatitude(p!.lat, 0)}, {formatLongitude(p!.lon, 0)}
            </strong>
            , {climateZone(p!.lat)}.
          </p>
        )}
      </QueryStatus>
      <p className="muted small">
        Plate reconstruction: GPlates Web Service, Müller et al. (2022). Coastlines show today's
        continental outlines moved back in time, not ancient sea levels. Other map layers (the grid,
        Wikipedia dots, ocean depth) stay at today's positions.
      </p>
    </>
  )
}
