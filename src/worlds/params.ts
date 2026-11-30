/**
 * What a player chooses about an invented world, and what follows from it
 * physically: year length, gravity, temperature, whether it is tidally
 * locked or too small for plate tectonics. The numbers are simple textbook
 * relationships, scaled from the Sun and Earth, so they can be explained.
 */
import { EARTH_RADIUS_KM } from '../lib/geo'

export type StarType = 'M' | 'K' | 'G' | 'F' | 'A'
export type Atmosphere = 'thin' | 'earth' | 'thick'

export interface WorldParams {
  /** Names the world and seeds everything random about it. */
  seed: string
  star: StarType
  /** Orbital distance in astronomical units (Earth = 1). */
  distanceAu: number
  /** Radius in Earth radii. */
  radiusEarths: number
  /** Length of a day in hours (ignored when tidally locked). */
  dayHours: number
  /** Axial tilt in degrees. */
  tiltDeg: number
  /** Share of the surface under water, in percent. */
  waterPct: number
  /** How strongly the air traps heat. */
  air: Atmosphere
  /** Number of tectonic plates at the start. */
  plates: number
}

/** Allowed values; a link outside them is rejected, not clamped. */
export const RANGES = {
  distanceAu: [0.02, 10],
  radiusEarths: [0.3, 1.6],
  dayHours: [4, 2400],
  tiltDeg: [0, 90],
  waterPct: [0, 100],
  plates: [4, 24],
} as const satisfies Partial<Record<keyof WorldParams, readonly [number, number]>>

/** Letters first, then letters, digits or hyphens: safe in a URL and readable as a name. */
export const SEED_PATTERN = /^[A-Za-z][A-Za-z0-9-]{0,23}$/

export const STAR_TYPES: readonly StarType[] = ['M', 'K', 'G', 'F', 'A']
export const ATMOSPHERES: readonly Atmosphere[] = ['thin', 'earth', 'thick']

export interface StarInfo {
  name: string
  /** Brightness relative to the Sun. */
  luminosity: number
  /** Mass relative to the Sun. */
  mass: number
  /** Radius relative to the Sun. */
  radius: number
  /** Surface temperature, kelvin (sets its colour). */
  temperatureK: number
  /** How long it shines steadily, billions of years. */
  lifetimeGyr: number
}

/** Typical main-sequence stars of each type. */
export const STARS: Record<StarType, StarInfo> = {
  M: {
    name: 'Red dwarf',
    luminosity: 0.04,
    mass: 0.4,
    radius: 0.45,
    temperatureK: 3400,
    lifetimeGyr: 200,
  },
  K: {
    name: 'Orange dwarf',
    luminosity: 0.35,
    mass: 0.75,
    radius: 0.8,
    temperatureK: 4600,
    lifetimeGyr: 30,
  },
  G: {
    name: 'Yellow dwarf, like the Sun',
    luminosity: 1,
    mass: 1,
    radius: 1,
    temperatureK: 5800,
    lifetimeGyr: 10,
  },
  F: {
    name: 'Yellow-white star',
    luminosity: 3,
    mass: 1.3,
    radius: 1.3,
    temperatureK: 6600,
    lifetimeGyr: 4,
  },
  A: {
    name: 'White star',
    luminosity: 20,
    mass: 2,
    radius: 1.8,
    temperatureK: 8500,
    lifetimeGyr: 1,
  },
}

/** Warming by each atmosphere, kelvin (Earth's greenhouse effect is about 33 K). */
export const GREENHOUSE_K: Record<Atmosphere, number> = { thin: 8, earth: 33, thick: 70 }

/** Earth's share of sunlight reflected back to space. */
const ALBEDO = 0.3

export const DEFAULT_PARAMS: Omit<WorldParams, 'seed'> = {
  star: 'G',
  distanceAu: 1,
  radiusEarths: 1,
  dayHours: 24,
  tiltDeg: 23.4,
  waterPct: 71,
  air: 'earth',
  plates: 12,
}

export interface Derived {
  star: StarInfo
  radiusKm: number
  /** Surface gravity, m/s² (same density as Earth, so it scales with radius). */
  gravity: number
  yearDays: number
  /** The conservative habitable zone for this star, AU. */
  habitableZone: [number, number]
  /** Without its atmosphere's warming, kelvin. */
  equilibriumK: number
  meanTemperatureC: number
  /** Too close to its star to keep spinning: one side always faces it. */
  tidallyLocked: boolean
  /** Small planets cool too fast to keep plates moving (like Mars). */
  tectonics: 'plates' | 'stagnant-lid'
  /** Atmospheric circulation cells per hemisphere (Earth has three). */
  circulationCells: number
  /** The star's apparent width compared with the Sun's from Earth. */
  starApparentSize: number
}

/** Below this radius (Earth radii) a planet's interior can't keep plates moving. */
export const STAGNANT_LID_BELOW = 0.6

export function derive(p: WorldParams): Derived {
  const star = STARS[p.star]
  const equilibriumK =
    (278.6 * Math.pow(star.luminosity, 0.25) * Math.pow(1 - ALBEDO, 0.25)) / Math.sqrt(p.distanceAu)
  // Tidal locking time grows with distance^6 and falls with star mass^2: over
  // a few billion years the Sun locks planets out to about 0.5 AU.
  const tidallyLocked = p.distanceAu < 0.5 * Math.cbrt(star.mass)
  return {
    star,
    radiusKm: p.radiusEarths * EARTH_RADIUS_KM,
    gravity: 9.81 * p.radiusEarths,
    // Kepler's third law: P² = a³ / M (years, AU, solar masses).
    yearDays: 365.25 * Math.sqrt(Math.pow(p.distanceAu, 3) / star.mass),
    // Kasting's conservative limits, scaled by the star's brightness.
    habitableZone: [Math.sqrt(star.luminosity / 1.1), Math.sqrt(star.luminosity / 0.53)],
    equilibriumK,
    meanTemperatureC: equilibriumK + GREENHOUSE_K[p.air] - 273.15,
    tidallyLocked,
    tectonics: p.radiusEarths < STAGNANT_LID_BELOW ? 'stagnant-lid' : 'plates',
    // Faster spin narrows the cells (Jupiter's bands); slow or locked worlds have one.
    circulationCells: tidallyLocked
      ? 1
      : Math.max(1, Math.min(7, Math.round(3 * Math.sqrt(24 / p.dayHours)))),
    starApparentSize: star.radius / p.distanceAu,
  }
}
