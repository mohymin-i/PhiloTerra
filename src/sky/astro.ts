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
import { wrapLongitude, type LatLon } from '../lib/geo'
import { mod } from '../lib/math'
import {
  dateToYear,
  formatCalendarYear,
  formatClock,
  yearToDate,
  type ClockFormat,
} from '../time/time'

const MS_PER_DAY = 86_400_000

/** astronomy-engine time from a decimal year (null outside JS Date range). */
export function astroTimeForYear(year: number): AstroTime | null {
  const d = yearToDate(year)
  return d ? new AstroTime(d) : null
}

/** Decimal year of an astronomy-engine time. */
export function yearOfAstroTime(t: AstroTime): number {
  return dateToYear(t.date)
}

export function observer(place: LatLon): Observer {
  return new Observer(place.lat, place.lon, 0)
}

/** Offset of local mean solar time from UT, in days. */
const solarOffsetDays = (lon: number) => lon / 360

/** Local mean solar time as days since the midnight that starts 1 Jan 2000 (J2000 is noon). */
const localSolarDays = (t: AstroTime, lon: number) => t.ut + 0.5 + solarOffsetDays(lon)

/** Which local solar day `t` falls on, as a whole-number day count. */
export function localSolarDay(t: AstroTime, lon: number): number {
  return Math.floor(localSolarDays(t, lon))
}

/** UT (J2000 days) of the local solar midnight that starts the day containing `t`. */
export function localMidnight(t: AstroTime, lon: number): AstroTime {
  return new AstroTime(localSolarDay(t, lon) - 0.5 - solarOffsetDays(lon))
}

/** Fraction of the local solar day (0 = midnight, 0.5 = solar noon). */
export function solarDayFraction(t: AstroTime, lon: number): number {
  const days = localSolarDays(t, lon)
  return days - Math.floor(days)
}

/** Local solar clock time, e.g. "06:42" (or "6:42 AM"); "—" for an event that doesn't happen. */
export function formatSolarTime(
  t: AstroTime | null,
  lon: number,
  clock: ClockFormat = '24h',
): string {
  return t ? formatClock(solarDayFraction(t, lon) * 1440, clock) : '—'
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

export function sunEvents(place: LatLon, t: AstroTime): SunEvents {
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

export function bodyHorizontal(body: Body, place: LatLon, t: AstroTime) {
  const obs = observer(place)
  const eq = Equator(body, t, obs, true, true)
  return Horizon(t, obs, eq.ra, eq.dec, 'normal')
}

export function sunAltitude(place: LatLon, t: AstroTime): number {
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
  return names[Math.round(mod(angle, 360) / 45) % 8]
}

/** The Moon's phase alone: cheap enough for every planetarium frame, unlike `moonInfo`'s searches. */
export function moonPhase(
  t: AstroTime,
): Pick<MoonInfo, 'phaseAngle' | 'phaseName' | 'illuminated'> {
  const phaseAngle = MoonPhase(t)
  return {
    phaseAngle,
    phaseName: phaseName(phaseAngle),
    illuminated: Illumination(Body.Moon, t).phase_fraction,
  }
}

export function moonInfo(place: LatLon, t: AstroTime): MoonInfo {
  const obs = observer(place)
  const start = localMidnight(t, place.lon)
  return {
    ...moonPhase(t),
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
  return dirs[Math.round(mod(az, 360) / 22.5) % 16]
}

/** Planets above 5° at a given moment, brightest first. */
export function visiblePlanets(place: LatLon, t: AstroTime): VisiblePlanet[] {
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
export function tonight(place: LatLon, t: AstroTime): AstroTime {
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
export function nextLocalSolarEclipse(place: LatLon, t: AstroTime): EclipseSummary {
  const e = SearchLocalSolarEclipse(t, observer(place))
  return {
    kind: e.kind,
    peak: e.peak.time,
    obscuration: e.obscuration,
    visible: e.peak.altitude > 0,
  }
}

/** Next lunar eclipse anywhere, and whether the Moon is up here at its peak. */
export function nextLunarEclipse(place: LatLon, t: AstroTime): EclipseSummary {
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
export function subsolarPoint(t: AstroTime): LatLon {
  const eq = Equator(Body.Sun, t, new Observer(0, 0, 0), true, true)
  return { lat: eq.dec, lon: wrapLongitude((eq.ra - SiderealTime(t)) * 15) }
}

/** Calendar date of an AstroTime in local solar time, e.g. "8 Apr 2024". */
export function formatSolarDate(t: AstroTime, lon: number): string {
  const d = new Date(t.date.getTime() + solarOffsetDays(lon) * MS_PER_DAY)
  const base = d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' })
  return `${base} ${formatCalendarYear(d.getUTCFullYear())}`
}
