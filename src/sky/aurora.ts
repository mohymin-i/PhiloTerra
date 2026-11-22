/**
 * NOAA SWPC OVATION aurora forecast (free, CORS-enabled): the probability of
 * visible aurora on a 1° grid for the next ~30–90 minutes. ~900 KB, so it is
 * cached for 30 minutes.
 */
import { MINUTE, fetchJson } from '../lib/fetcher'

const URL_OVATION = 'https://services.swpc.noaa.gov/json/ovation_aurora_latest.json'

export interface AuroraGrid {
  forecastTime: string
  /** [lon (-180..180), lat, probability %] for cells with any chance. */
  points: [number, number, number][]
  /** probability by "lon_lat" (integer degrees, lon 0..359). */
  at(lat: number, lon: number): number
}

export async function loadAurora(): Promise<AuroraGrid> {
  const r = await fetchJson<{ 'Forecast Time': string; coordinates: [number, number, number][] }>(
    URL_OVATION,
    { ttlMs: 30 * MINUTE },
  )
  const grid = new Map<string, number>()
  const points: [number, number, number][] = []
  for (const [lon, lat, p] of r.coordinates) {
    grid.set(`${lon}_${lat}`, p)
    if (p > 0) points.push([lon > 180 ? lon - 360 : lon, lat, p])
  }
  return {
    forecastTime: r['Forecast Time'],
    points,
    at(lat, lon) {
      const lo = ((Math.round(lon) % 360) + 360) % 360
      return grid.get(`${lo}_${Math.round(lat)}`) ?? 0
    },
  }
}

/**
 * Chance of seeing aurora from a place: overhead, or low on the poleward
 * horizon when the oval is up to ~8° of latitude (~900 km) away.
 */
export function auroraOutlook(grid: AuroraGrid, lat: number, lon: number) {
  const overhead = grid.at(lat, lon)
  const dir = lat >= 0 ? 1 : -1
  let horizon = 0
  for (let d = 1; d <= 8; d++) horizon = Math.max(horizon, grid.at(lat + dir * d, lon))
  return { overhead, horizon }
}
