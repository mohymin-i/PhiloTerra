import { ICE_STEP } from '../../coastlines/grids'
import { QueryStatus } from '../../components/ui'
import { coordKey } from '../../lib/geo'
import { coastlines, MODEL_REACH } from '../../data/coastlines'
import { elevationAt, seaLevelAt } from '../../data/earth'
import { useQuery } from '../../lib/useQuery'
import { formatHeight, type Units } from '../../lib/units'
import { useAppStore } from '../../state/store'
import { formatYear, nowYear } from '../../time/time'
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

const capitalized = (text: string) => text[0].toUpperCase() + text.slice(1)

export function SeaLevelPanel({ place, year }: PanelProps) {
  const key = `elev:${coordKey(place, 4)}`
  // Against the ground here, which has sunk and risen; the world's average where no model says.
  const bp = Math.round(1950 - year)
  const modelled = bp > 50
  const local = modelled && bp <= MODEL_REACH
  const query = useQuery(modelled ? `${key}:${bp}` : key, async () => {
    const [ground, earth] = await Promise.all([
      elevationAt(place.lat, place.lon),
      modelled ? coastlines.earthAt(bp) : null,
    ])
    return {
      ...ground,
      sea: earth ? earth.seaLevel(place.lat, place.lon) : seaLevelAt(year),
      iceMetres: (earth?.ice?.(place.lat, place.lon) ?? 0) * ICE_STEP,
    }
  })
  const future = year > nowYear()
  const when = `${future ? 'by' : 'around'} ${formatYear(year)}`
  const units = useAppStore((s) => s.units)

  return (
    <QueryStatus query={query} empty="">
      {({ metres: elev, atSea, sea, iceMetres }) => {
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
            {iceMetres > ICE_STEP && (
              <p>
                {capitalized(when)}, an ice sheet about{' '}
                <strong>{formatHeight(Math.round(iceMetres / 100) * 100 || 50, units)}</strong>{' '}
                thick covered this place.
              </p>
            )}
            {changed && iceMetres <= ICE_STEP && (
              <p>
                {capitalized(when)}, {local ? 'the sea' : 'sea level'}{' '}
                {future ? 'is projected to be' : local ? 'stood' : 'was'} about{' '}
                <strong>
                  {formatHeight(sea, units)} {sea < 0 ? 'lower' : 'higher'}
                </strong>{' '}
                {local && 'against the ground here '}than today
                {consequence(elev - sea, atSea, future, units)}
              </p>
            )}
            <p className="muted small">
              {local
                ? 'Sea level against the ground here, which the ice sheets pressed down and which has moved since: modelled by De Groeve et al. (2022) for the last 26,000 years, and from PaleoMIST (Gowan et al. 2021) before. '
                : modelled
                  ? 'Global average sea level, from ocean sediments (Spratt & Lisiecki 2016; Miller et al. 2020). Local land movement is not included. '
                  : 'Global average sea level (future values are IPCC AR6 medians for intermediate emissions). Local land movement is not included. '}
              Elevation: Copernicus DEM via Open-Meteo (a surface model: in towns and forests it can
              include buildings and trees); sea depth: NOAA ETOPO1 (coarse).
            </p>
          </>
        )
      }}
    </QueryStatus>
  )
}
