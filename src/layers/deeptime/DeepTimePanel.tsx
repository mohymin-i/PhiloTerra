import { QueryStatus } from '../../components/ui'
import { atlas, landscape, snapMa, type MapInfo, type PaleoPosition } from '../../data/deepTime'
import { sampleMap } from '../../deeptime/paleoMap'
import { formatLatitude, formatLongitude } from '../../lib/geo'
import { useQuery } from '../../lib/useQuery'
import { formatHeight } from '../../lib/units'
import { useAppStore } from '../../state/store'
import { yearToMa } from '../../time/time'
import { periodAt } from '../../time/periods'
import type { PanelProps } from '../types'
import { usePaleoPosition } from './usePaleoPosition'

function climateZone(lat: number): string {
  const a = Math.abs(lat)
  if (a < 15) return 'in the tropics'
  if (a < 35) return 'in the subtropics'
  if (a < 60) return 'at mid-latitudes'
  return 'near the pole'
}

/** "66 million years ago", "2.5 million years ago", "300,000 years ago". */
function ago(ma: number): string {
  if (ma >= 1) return `${ma >= 10 ? Math.round(ma) : Number(ma.toFixed(1))} million years ago`
  return `${(Math.round(ma * 100) * 10_000).toLocaleString('en')} years ago`
}

const mapName = (m: MapInfo) => `${m.name} (${m.ma} million years ago)`

export function DeepTimePanel({ place, year }: PanelProps) {
  const units = useAppStore((s) => s.units)
  // The snapped time throughout, so the words match the map shown.
  const ma = snapMa(yearToMa(year))
  const when = ago(Math.max(yearToMa(year), 0.01))
  const period = periodAt(ma)
  const position = usePaleoPosition(place, ma)
  const surface = useQuery(`deepsurface:${ma}`, () => atlas.surfaceAt(ma))

  function where(p: PaleoPosition) {
    if (p.kind === 'younger') {
      return `The ground here is younger: the plate model has it forming about ${ago(p.formedMa)}.`
    }
    if (p.kind === 'untraced') return "The plate model doesn't carry the ground here back in time."
    return null
  }

  return (
    <>
      {period && (
        <p>
          <strong>{period.name} period</strong>
          <span className="muted"> · {period.note}</span>
        </p>
      )}
      <QueryStatus query={position} empty="">
        {(p) =>
          p.kind === 'moved' ? (
            <QueryStatus query={surface} empty="">
              {(s) => {
                const h = Math.round(sampleMap(s.heights, p.lat, p.lon) / 10) * 10
                return (
                  <p>
                    {when.replace(/^./, (c) => c.toUpperCase())}, the ground here was at{' '}
                    <strong>
                      {formatLatitude(p.lat, 0)}, {formatLongitude(p.lon, 0)}
                    </strong>
                    , {climateZone(p.lat)}: <strong>{landscape(h)}</strong>,{' '}
                    {h < 0
                      ? `about ${formatHeight(h, units)} deep`
                      : `about ${formatHeight(h, units)} above the sea`}
                    .
                  </p>
                )
              }}
            </QueryStatus>
          ) : (
            <p>{where(p)}</p>
          )
        }
      </QueryStatus>
      {surface.data && (
        <p className="muted small">
          {surface.data.younger === surface.data.older
            ? `Map: ${mapName(surface.data.younger)}`
            : `Drawn from the maps of the ${mapName(surface.data.younger)} and ${mapName(surface.data.older)}, each carried along its plates to this time`}
          , from Scotese &amp; Wright's PALEOMAP PaleoDEMs (2018), on Scotese's PALEOMAP plate
          model. Other map layers (the grid, Wikipedia dots, ocean depth) stay at today's positions.
        </p>
      )}
    </>
  )
}
