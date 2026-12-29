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
  KM_PER_AU,
  type LocalSolarEclipseInfo,
  MoonPhase,
  NextLocalSolarEclipse,
  Observer,
  SearchAltitude,
  SearchLocalSolarEclipse,
  SearchLunarEclipse,
  SearchMoonPhase,
  SearchRiseSet,
  SiderealTime,
} from 'astronomy-engine'
import { wrapLongitude, type LatLon } from '../lib/geo'
import { clamp, mod } from '../lib/math'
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

/** The Sun's and the Moon's mean radii, km. */
const SUN_RADIUS_KM = 695_700
const MOON_RADIUS_KM = 1737.4

/**
 * The share of the Sun's disc the Moon covers, seen from a place at a moment,
 * and the kind of eclipse that is (null when the discs don't meet).
 */
export function sunCovered(
  place: LatLon,
  t: AstroTime,
): { obscuration: number; kind: 'partial' | 'annular' | 'total' | null } {
  const disc = (body: Body, radiusKm: number) => {
    const { vec } = Equator(body, t, observer(place), true, true)
    const distance = vec.Length()
    return { vec, distance, radius: Math.asin(radiusKm / (distance * KM_PER_AU)) }
  }
  const sun = disc(Body.Sun, SUN_RADIUS_KM)
  const moon = disc(Body.Moon, MOON_RADIUS_KM)
  // Half the chord between the two directions gives small angles their full precision.
  const half =
    Math.hypot(
      sun.vec.x / sun.distance - moon.vec.x / moon.distance,
      sun.vec.y / sun.distance - moon.vec.y / moon.distance,
      sun.vec.z / sun.distance - moon.vec.z / moon.distance,
    ) / 2
  const apart = 2 * Math.asin(Math.min(1, half))
  const [r, m] = [sun.radius, moon.radius]
  if (apart >= r + m) return { obscuration: 0, kind: null }
  if (m >= apart + r) return { obscuration: 1, kind: 'total' }
  if (r >= apart + m) return { obscuration: (m / r) ** 2, kind: 'annular' }
  // Two circles' overlap: a segment of each, cut off by the line through where they cross.
  const segment = (own: number, other: number) => {
    const angle = Math.acos(clamp((apart ** 2 + own ** 2 - other ** 2) / (2 * apart * own), -1, 1))
    return own ** 2 * (angle - Math.sin(2 * angle) / 2)
  }
  return { obscuration: (segment(r, m) + segment(m, r)) / (Math.PI * r ** 2), kind: 'partial' }
}

/** A solar eclipse as a place sees it. */
export interface SolarEclipse {
  kind: string
  /** When the most of the Sun is covered with the Sun still up. */
  best: AstroTime
  /** The share of the Sun covered then. */
  obscuration: number
  /** Where the peak comes below the horizon: the Sun rises or sets eclipsed, at its best then. */
  at: 'sunrise' | 'sunset' | null
}

/** What a place sees of an eclipse: its peak or, with the Sun down then, the sunrise or sunset nearest it. */
function seenFrom(place: LatLon, e: LocalSolarEclipseInfo): SolarEclipse {
  if (e.peak.altitude > 0) {
    return { kind: e.kind, best: e.peak.time, obscuration: e.obscuration, at: null }
  }
  const up = (ut: number) => bodyHorizontal(Body.Sun, place, new AstroTime(ut)).altitude > 0
  /** The moment the Sun crosses the horizon between a time it is up and the peak, when it isn't. */
  const crossing = (light: number) => {
    let dark = e.peak.time.ut
    for (let i = 0; i < 30; i++) {
      const middle = (light + dark) / 2
      if (up(middle)) light = middle
      else dark = middle
    }
    return new AstroTime(light)
  }
  const seen = (
    [
      ['sunset', e.partial_begin],
      ['sunrise', e.partial_end],
    ] as const
  )
    .filter(([, event]) => up(event.time.ut))
    .map(([at, event]) => {
      const best = crossing(event.time.ut)
      const { obscuration, kind } = sunCovered(place, best)
      return { kind: kind ?? 'partial', best, obscuration, at }
    })
  // Around midnight in a high summer the Sun may set and rise again in one eclipse.
  return seen.reduce((a, b) => (b.obscuration > a.obscuration ? b : a))
}

/** Next solar eclipse to be seen from this place, at the most the place sees of it. */
export function nextLocalSolarEclipse(place: LatLon, t: AstroTime): SolarEclipse {
  let e = SearchLocalSolarEclipse(t, observer(place))
  for (;;) {
    const seen = seenFrom(place, e)
    // One that would be "0% covered" is none to wait for.
    if (seen.obscuration >= 0.005) return seen
    e = NextLocalSolarEclipse(e.peak.time, observer(place))
  }
}

export interface LunarEclipse {
  kind: string
  peak: AstroTime
  /** Whether the Moon is up here at the peak, only during another part of it, or not at all. */
  visible: 'peak' | 'part' | 'no'
}

/** Next lunar eclipse anywhere, and what of it can be seen here. */
export function nextLunarEclipse(place: LatLon, t: AstroTime): LunarEclipse {
  let e = SearchLunarEclipse(t)
  // Skip faint penumbral eclipses; few people notice them.
  for (let i = 0; i < 10 && e.kind === 'penumbral'; i++) {
    e = SearchLunarEclipse(new AstroTime(e.peak.ut + 10))
  }
  const up = (minutes: number) =>
    bodyHorizontal(Body.Moon, place, e.peak.AddDays(minutes / 1440)).altitude > 0
  return {
    kind: e.kind,
    peak: e.peak,
    // (`sd_partial`: half the time the Moon spends touching the Earth's dark shadow.)
    visible: up(0) ? 'peak' : up(-e.sd_partial) || up(e.sd_partial) ? 'part' : 'no',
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
