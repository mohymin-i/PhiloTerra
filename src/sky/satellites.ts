/**
 * Space station passes, computed in the browser with satellite.js (SGP4)
 * from CelesTrak orbital elements (free, CORS-enabled). Elements are cached
 * for 12 hours, in line with CelesTrak's request not to poll more often.
 */
import {
  degreesToRadians,
  ecfToLookAngles,
  eciToEcf,
  gstime,
  json2satrec,
  propagate,
  type SatRec,
} from 'satellite.js'
import { AstroTime, Body, GeoVector, Rotation_EQJ_EQD, RotateVector } from 'astronomy-engine'
import { HOUR, fetchJson } from '../lib/fetcher'
import { EARTH_RADIUS_KM, type LatLon } from '../lib/geo'
import { mod } from '../lib/math'
import { sunAltitude } from './astro'

const STATIONS_URL = 'https://celestrak.org/NORAD/elements/gp.php?GROUP=stations&FORMAT=json'

/** Satellites worth looking for with the naked eye, by NORAD id. */
export const STATIONS: Record<number, string> = {
  25544: 'ISS',
  48274: 'Tiangong',
}

type Omm = Parameters<typeof json2satrec>[0] & { NORAD_CAT_ID: number; EPOCH: string }

export async function loadStations(): Promise<{ name: string; satrec: SatRec; epoch: Date }[]> {
  const omms = await fetchJson<Omm[]>(STATIONS_URL, { ttlMs: 12 * HOUR })
  return omms
    .filter((o) => STATIONS[o.NORAD_CAT_ID])
    .map((o) => ({
      name: STATIONS[o.NORAD_CAT_ID],
      satrec: json2satrec(o),
      epoch: new Date(`${o.EPOCH}Z`),
    }))
}

export interface Pass {
  satellite: string
  start: Date
  peak: Date
  end: Date
  maxElevation: number
  startAzimuth: number
  endAzimuth: number
  /** Sunlit satellite against a dark sky: actually visible to the eye. */
  visible: boolean
}

/** Sun direction (unit vector, equator of date ≈ the TEME frame of SGP4). */
function sunDirection(t: AstroTime): [number, number, number] {
  const v = RotateVector(Rotation_EQJ_EQD(t), GeoVector(Body.Sun, t, true))
  const n = Math.hypot(v.x, v.y, v.z)
  return [v.x / n, v.y / n, v.z / n]
}

/** Whether a satellite (ECI position, km) is outside Earth's cylindrical shadow. */
export function isSunlit(
  p: { x: number; y: number; z: number },
  sun: [number, number, number],
): boolean {
  const along = p.x * sun[0] + p.y * sun[1] + p.z * sun[2]
  if (along > 0) return true
  const perp = Math.hypot(p.x - along * sun[0], p.y - along * sun[1], p.z - along * sun[2])
  return perp > EARTH_RADIUS_KM
}

const MIN_ELEVATION = 10

/**
 * The farthest from the equator a station rises 10° up: the ISS's orbit
 * reaches 51.6° north and south, and from about 415 km up it climbs past 10°
 * for anyone within 12.4° of the ground beneath it.
 */
export const MAX_PASS_LATITUDE = 64

/** Passes above 10° within `days` of `from`, by stepping SGP4 every 20 s. */
export function findPasses(
  name: string,
  satrec: SatRec,
  place: LatLon,
  from: Date,
  days = 3,
): Pass[] {
  const observer = {
    latitude: degreesToRadians(place.lat),
    longitude: degreesToRadians(place.lon),
    height: 0,
  }
  const passes: Pass[] = []
  let current: Pass | null = null
  const stepMs = 20_000
  const end = from.getTime() + days * 86_400_000
  for (let ms = from.getTime(); ms <= end; ms += stepMs) {
    const date = new Date(ms)
    const pv = propagate(satrec, date)
    if (!pv || typeof pv.position !== 'object') continue
    const look = ecfToLookAngles(observer, eciToEcf(pv.position, gstime(date)))
    const el = (look.elevation * 180) / Math.PI
    const az = mod((look.azimuth * 180) / Math.PI, 360)
    if (el >= MIN_ELEVATION) {
      if (!current) {
        current = {
          satellite: name,
          start: date,
          peak: date,
          end: date,
          maxElevation: el,
          startAzimuth: az,
          endAzimuth: az,
          visible: false,
        }
      }
      current.end = date
      current.endAzimuth = az
      if (el > current.maxElevation) {
        current.maxElevation = el
        current.peak = date
      }
      // Check visibility once a minute to keep the search fast.
      if (!current.visible && ms % 60_000 < stepMs) {
        const t = new AstroTime(date)
        current.visible = sunAltitude(place, t) < -6 && isSunlit(pv.position, sunDirection(t))
      }
    } else if (current) {
      passes.push(current)
      current = null
    }
  }
  return passes
}

/** Next passes of all stations, soonest first. */
export async function stationPasses(place: LatLon, from: Date): Promise<Pass[]> {
  const stations = await loadStations()
  return stations
    .flatMap((s) => findPasses(s.name, s.satrec, place, from))
    .sort((a, b) => a.start.getTime() - b.start.getTime())
}
