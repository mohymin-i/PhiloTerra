/**
 * NOAA SWPC OVATION aurora forecast (free, CORS-enabled): the probability of
 * visible aurora on a 1° grid for the next ~30–90 minutes. ~900 KB, so it is
 * cached for 30 minutes.
 */
import { MINUTE, fetchJson } from '../lib/fetcher'
import { wrapLongitude } from '../lib/geo'
import { mod } from '../lib/math'

const URL_OVATION = 'https://services.swpc.noaa.gov/json/ovation_aurora_latest.json'

export interface AuroraGrid {
  forecastTime: Date
  /** [lon (-180..180), lat, probability %] for cells with any chance. */
  points: [number, number, number][]
  /** Probability (%) at a point, from the nearest whole-degree cell. */
  at(lat: number, lon: number): number
}

export async function loadAurora(): Promise<AuroraGrid> {
  const r = await fetchJson<{ 'Forecast Time': string; coordinates: [number, number, number][] }>(
    URL_OVATION,
    { ttlMs: 30 * MINUTE },
  )
  const forecastTime = new Date(r['Forecast Time'])
  if (Number.isNaN(forecastTime.getTime())) {
    throw new Error(`Unreadable aurora forecast time: ${r['Forecast Time']}`)
  }
  // The grid covers every whole degree: lon 0..359, lat -90..90.
  const grid = new Map<string, number>()
  const points: [number, number, number][] = []
  for (const [lon, lat, p] of r.coordinates) {
    grid.set(`${lon}_${lat}`, p)
    if (p > 0) points.push([wrapLongitude(lon), lat, p])
  }
  return {
    forecastTime,
    points,
    at(lat, lon) {
      const key = `${mod(Math.round(lon), 360)}_${Math.round(lat)}`
      const p = grid.get(key)
      if (p === undefined) throw new Error(`No aurora forecast for cell ${key}`)
      return p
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
  // Up to 8° poleward, stopping at the pole.
  for (let d = 1; d <= 8 && Math.abs(lat + dir * d) <= 90; d++) {
    horizon = Math.max(horizon, grid.at(lat + dir * d, lon))
  }
  return { overhead, horizon }
}
