/**
 * Sky calculations in the browser with astronomy-engine (MIT), so the sky
 * features cost no API calls at all.
 *
 * Times are expressed in local *solar* time (from longitude): the only local
 * time that makes sense across history, since time zones only date from the
 * 1880s and we have no offline time-zone lookup.
 */
import {
  AstroTime,
  Body,
  Equator,
  Horizon,
  Illumination,
  MoonPhase,
  Observer,
  SearchAltitude,
  SearchLocalSolarEclipse,
  SearchLunarEclipse,
  SearchMoonPhase,
  SearchRiseSet,
  SiderealTime,
} from 'astronomy-engine'
import { yearToDate } from '../time/time'

const J2000_MS = Date.UTC(2000, 0, 1, 12)
const MS_PER_DAY = 86_400_000

export interface Place {
  lat: number
  lon: number
}

/** astronomy-engine time from a decimal year (null outside JS Date range). */
export function astroTimeForYear(year: number): AstroTime | null {
  const d = yearToDate(year)
  return d ? new AstroTime((d.getTime() - J2000_MS) / MS_PER_DAY) : null
}

export function observer(place: Place): Observer {
  return new Observer(place.lat, place.lon, 0)
}

/** Offset of local mean solar time from UT, in days. */
const solarOffsetDays = (lon: number) => lon / 360

/** UT (J2000 days) of the local solar midnight that starts the day containing `t`. */
export function localMidnight(t: AstroTime, lon: number): AstroTime {
  const localDays = t.ut + 0.5 + solarOffsetDays(lon)
  return new AstroTime(Math.floor(localDays) - 0.5 - solarOffsetDays(lon))
}

/** Local solar clock time, e.g. "06:42". */
export function formatSolarTime(t: AstroTime | null, lon: number): string {
  if (!t) return '—'
  const local = t.ut + 0.5 + solarOffsetDays(lon)
  const minutes = Math.round((local - Math.floor(local)) * 1440) % 1440
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}

/** Fraction of the local solar day (0 = midnight, 0.5 = solar noon). */
export function solarDayFraction(t: AstroTime, lon: number): number {
  const local = t.ut + 0.5 + solarOffsetDays(lon)
  return local - Math.floor(local)
}

export interface SunEvents {
  /** Polar day/night: the Sun never rises or never sets on this day. */
  polar: 'day' | 'night' | null
  sunrise: AstroTime | null
  sunset: AstroTime | null
  civilDawn: AstroTime | null
  civilDusk: AstroTime | null
  astronomicalDusk: AstroTime | null
  astronomicalDawn: AstroTime | null
}

export function sunEvents(place: Place, t: AstroTime): SunEvents {
  const obs = observer(place)
  const start = localMidnight(t, place.lon)
  const sunrise = SearchRiseSet(Body.Sun, obs, +1, start, 1)
  const sunset = SearchRiseSet(Body.Sun, obs, -1, start, 1)
  let polar: SunEvents['polar'] = null
  if (!sunrise && !sunset) {
    const noon = new AstroTime(start.ut + 0.5)
    polar = sunAltitude(place, noon) > 0 ? 'day' : 'night'
  }
  return {
    polar,
    sunrise,
    sunset,
    civilDawn: SearchAltitude(Body.Sun, obs, +1, start, 1, -6),
    civilDusk: SearchAltitude(Body.Sun, obs, -1, start, 1, -6),
    astronomicalDawn: SearchAltitude(Body.Sun, obs, +1, start, 1, -18),
    astronomicalDusk: SearchAltitude(Body.Sun, obs, -1, start, 1, -18),
  }
}

export function bodyHorizontal(body: Body, place: Place, t: AstroTime) {
  const obs = observer(place)
  const eq = Equator(body, t, obs, true, true)
  return Horizon(t, obs, eq.ra, eq.dec, 'normal')
}

export function sunAltitude(place: Place, t: AstroTime): number {
  return bodyHorizontal(Body.Sun, place, t).altitude
}

export interface MoonInfo {
  /** 0 = new, 90 = first quarter, 180 = full, 270 = last quarter. */
  phaseAngle: number
  phaseName: string
  illuminated: number
  moonrise: AstroTime | null
  moonset: AstroTime | null
  nextFull: AstroTime | null
  nextNew: AstroTime | null
}

export function phaseName(angle: number): string {
  const names = [
    'New moon',
    'Waxing crescent',
    'First quarter',
    'Waxing gibbous',
    'Full moon',
    'Waning gibbous',
    'Last quarter',
    'Waning crescent',
  ]
  return names[Math.round((((angle % 360) + 360) % 360) / 45) % 8]
}

export function moonInfo(place: Place, t: AstroTime): MoonInfo {
  const obs = observer(place)
  const start = localMidnight(t, place.lon)
  const phaseAngle = MoonPhase(t)
  return {
    phaseAngle,
    phaseName: phaseName(phaseAngle),
    illuminated: Illumination(Body.Moon, t).phase_fraction,
    moonrise: SearchRiseSet(Body.Moon, obs, +1, start, 1),
    moonset: SearchRiseSet(Body.Moon, obs, -1, start, 1),
    nextFull: SearchMoonPhase(180, t, 40),
    nextNew: SearchMoonPhase(0, t, 40),
  }
}

export const PLANETS = [Body.Mercury, Body.Venus, Body.Mars, Body.Jupiter, Body.Saturn] as const

export interface VisiblePlanet {
  name: string
  altitude: number
  azimuth: number
  magnitude: number
}

/** 16-point compass direction for an azimuth in degrees. */
export function compass(az: number): string {
  const dirs = 'N NNE NE ENE E ESE SE SSE S SSW SW WSW W WNW NW NNW'.split(' ')
  return dirs[Math.round((((az % 360) + 360) % 360) / 22.5) % 16]
}

/** Planets above 5° at a given moment, brightest first. */
export function visiblePlanets(place: Place, t: AstroTime): VisiblePlanet[] {
  return PLANETS.map((body) => {
    const h = bodyHorizontal(body, place, t)
    return {
      name: body,
      altitude: h.altitude,
      azimuth: h.azimuth,
      magnitude: Illumination(body, t).mag,
    }
  })
    .filter((p) => p.altitude > 5)
    .sort((a, b) => a.magnitude - b.magnitude)
}

/** A good stargazing moment for the night of `t`: astronomical dusk, or a fallback. */
export function tonight(place: Place, t: AstroTime): AstroTime {
  const e = sunEvents(place, t)
  if (e.astronomicalDusk) return e.astronomicalDusk
  if (e.sunset) return new AstroTime(e.sunset.ut + 1.5 / 24)
  // Polar day/night: use local solar midnight of the following night.
  return new AstroTime(localMidnight(t, place.lon).ut + 1)
}

export interface EclipseSummary {
  kind: string
  peak: AstroTime
  /** Fraction of the Sun covered (solar) at this place. */
  obscuration?: number
  /** Whether the eclipse is visible from this place. */
  visible: boolean
}

/** Next solar eclipse visible from this place (within ~ a few decades). */
export function nextLocalSolarEclipse(place: Place, t: AstroTime): EclipseSummary {
  const e = SearchLocalSolarEclipse(t, observer(place))
  return {
    kind: e.kind,
    peak: e.peak.time,
    obscuration: e.obscuration,
    visible: e.peak.altitude > 0,
  }
}

/** Next lunar eclipse anywhere, and whether the Moon is up here at its peak. */
export function nextLunarEclipse(place: Place, t: AstroTime): EclipseSummary {
  let e = SearchLunarEclipse(t)
  // Skip faint penumbral eclipses; few people notice them.
  for (let i = 0; i < 10 && e.kind === 'penumbral'; i++) {
    e = SearchLunarEclipse(new AstroTime(e.peak.ut + 10))
  }
  return {
    kind: e.kind,
    peak: e.peak,
    visible: bodyHorizontal(Body.Moon, place, e.peak).altitude > 0,
  }
}

/** Point on Earth where the Sun is directly overhead (for day/night shading). */
export function subsolarPoint(t: AstroTime): { lat: number; lon: number } {
  const eq = Equator(Body.Sun, t, new Observer(0, 0, 0), true, true)
  const gast = SiderealTime(t)
  let lon = (eq.ra - gast) * 15
  lon = ((((lon + 180) % 360) + 360) % 360) - 180
  return { lat: eq.dec, lon }
}

/** Calendar date of an AstroTime in local solar time, e.g. "8 Apr 2024". */
export function formatSolarDate(t: AstroTime, lon: number): string {
  const d = new Date(J2000_MS + (t.ut + solarOffsetDays(lon)) * MS_PER_DAY)
  const y = d.getUTCFullYear()
  const base = d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' })
  return `${base} ${y <= 0 ? `${1 - y} BCE` : y}`
}
