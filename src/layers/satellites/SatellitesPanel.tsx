import { AstroTime } from 'astronomy-engine'
import { QueryStatus } from '../../components/ui'
import { coordKey } from '../../lib/geo'
import { compass } from '../../lib/geo'
import { formatSolarDate, formatSolarTime } from '../../sky/astro'
import { MAX_PASS_LATITUDE, stationPasses, type Pass } from '../../sky/satellites'
import { useQuery } from '../../lib/useQuery'
import { useAppStore } from '../../state/store'
import { yearToDate } from '../../time/time'
import type { PanelProps } from '../types'

export function SatellitesPanel({ place, year }: PanelProps) {
  // The layer only supports years near the present, well inside JS Date range.
  const from = yearToDate(year)!
  // Recompute per ~10 minutes of slider time and per ~1 km of place.
  const key = `passes:${coordKey(place, 2)}:${Math.floor(from.getTime() / 600_000)}`
  const query = useQuery(key, () => stationPasses(place, from))
  const clock = useAppStore((s) => s.clock)
  const time = (d: Date) => formatSolarTime(new AstroTime(d), place.lon, clock)

  return (
    <QueryStatus
      query={query}
      isEmpty={(p) => p.length === 0}
      empty={
        Math.abs(place.lat) > MAX_PASS_LATITUDE
          ? 'No passes here: the stations orbit too far from the poles to rise 10° above the horizon this far north or south.'
          : 'No passes above 10° in the next 3 days.'
      }
    >
      {(passes) => {
        const visible = passes.filter((p) => p.visible)
        const shown: Pass[] = (visible.length ? visible : passes).slice(0, 6)
        return (
          <>
            <p className="muted small">
              {visible.length
                ? 'Visible passes in the next 3 days (sunlit station, dark sky):'
                : 'No visible passes in the next 3 days; all passes overhead:'}
            </p>
            <ul className="item-list">
              {shown.map((p) => (
                <li key={`${p.satellite}${p.start.getTime()}`}>
                  <strong>{p.satellite}</strong>{' '}
                  {formatSolarDate(new AstroTime(p.start), place.lon)}, {time(p.start)}–
                  {time(p.end)}
                  <p className="muted small">
                    {compass(p.startAzimuth)} → {compass(p.endAzimuth)}, up to{' '}
                    {Math.round(p.maxElevation)}° high
                  </p>
                </li>
              ))}
            </ul>
            <p className="muted small">Orbits from CelesTrak; times in local solar time.</p>
          </>
        )
      }}
    </QueryStatus>
  )
}
