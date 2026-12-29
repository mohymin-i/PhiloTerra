/**
 * What a player chooses about an invented world, and what follows from it
 * physically: year length, gravity, temperature, whether it is tidally
 * locked or too small for plate tectonics. Each comes from a published
 * model or measurement (cited where it is used), simple enough to explain.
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
  /** Whether plants cover the land where the climate lets them, or it is bare rock. */
  life: boolean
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

/**
 * Typical main-sequence (dwarf) stars of each type: an M2, K2, G2, F5 and A2
 * dwarf, from Mamajek's dwarf sequence table (the basis of Pecaut &
 * Mamajek 2013, ApJS 208, 9): temperature, luminosity (10^logL), radius
 * and mass. Lifetime on the main sequence scales as mass ÷ luminosity, from
 * the Sun's 10 billion years.
 */
export const STARS: Record<StarType, StarInfo> = {
  M: {
    name: 'Red dwarf (M2)',
    luminosity: 0.029,
    mass: 0.44,
    radius: 0.446,
    temperatureK: 3560,
    lifetimeGyr: (10 * 0.44) / 0.029,
  },
  K: {
    name: 'Orange dwarf (K2)',
    luminosity: 0.37,
    mass: 0.82,
    radius: 0.783,
    temperatureK: 5100,
    lifetimeGyr: (10 * 0.82) / 0.37,
  },
  G: {
    name: 'Yellow dwarf, like the Sun (G2)',
    luminosity: 1,
    mass: 1,
    radius: 1,
    temperatureK: 5770,
    lifetimeGyr: 10,
  },
  F: {
    name: 'Yellow-white star (F5)',
    luminosity: 3.63,
    mass: 1.33,
    radius: 1.473,
    temperatureK: 6550,
    lifetimeGyr: (10 * 1.33) / 3.63,
  },
  A: {
    name: 'White star (A2)',
    luminosity: 24,
    mass: 1.98,
    radius: 2.117,
    temperatureK: 8800,
    lifetimeGyr: (10 * 1.98) / 24,
  },
}

/**
 * Warming by each atmosphere, kelvin: Mars's thin CO₂ air gives about 5 K,
 * Earth's about 33 K; "thick" is about what the young Earth needed to stay
 * unfrozen under a Sun a quarter fainter (the faint young Sun problem).
 */
export const GREENHOUSE_K: Record<Atmosphere, number> = { thin: 5, earth: 33, thick: 60 }

/** Earth's Bond albedo: the share of sunlight reflected back to space. */
const ALBEDO = 0.3

/**
 * The settings a world's geology depends on (its name, size, water and
 * plates). The star, orbit, day, tilt, air and life shape only its climate
 * and what covers its ground, so changing them doesn't rebuild its history.
 */
export function geologyKey(p: WorldParams): string {
  return [p.seed, p.radiusEarths, p.waterPct, p.plates].join('_')
}

/** The climate settings (star, orbit, day, tilt, air, life), as a short URL-safe string. */
export function climateKey(p: WorldParams): string {
  const life = p.life ? 'life' : LIFELESS
  return [p.star, p.distanceAu, p.dayHours, p.tiltDeg, p.air, life].join('~')
}

/** How a world without life says so in links and climate keys. */
export const LIFELESS = 'lifeless'

/** A world's params with the climate settings of a `climateKey` string. */
export function withClimate(p: WorldParams, key: string): WorldParams {
  const [star, distanceAu, dayHours, tiltDeg, air, life] = key.split('~')
  if (
    !STAR_TYPES.includes(star as StarType) ||
    !ATMOSPHERES.includes(air as Atmosphere) ||
    !['life', LIFELESS].includes(life)
  ) {
    throw new Error(`Not a climate: ${key}`)
  }
  return {
    ...p,
    star: star as StarType,
    distanceAu: Number(distanceAu),
    dayHours: Number(dayHours),
    tiltDeg: Number(tiltDeg),
    air: air as Atmosphere,
    life: life === 'life',
  }
}

export const DEFAULT_PARAMS: Omit<WorldParams, 'seed'> = {
  star: 'G',
  distanceAu: 1,
  radiusEarths: 1,
  dayHours: 24,
  tiltDeg: 23.4,
  waterPct: 71,
  air: 'earth',
  plates: 12,
  life: true,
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

/**
 * Below this radius (Earth radii) a planet's interior can't keep plates
 * moving. Mars (0.53), Mercury and the Moon are one-plate "stagnant lid"
 * worlds; whether larger planets always have plate tectonics is still
 * debated (Venus, at 0.95, has none, probably for lack of water), so this
 * is a simple size cut, not a law.
 */
export const STAGNANT_LID_BELOW = 0.6

/**
 * The habitable zone's edges (AU): where a planet's flux, as a share of
 * Earth's, matches the runaway greenhouse (inner) and maximum greenhouse
 * (outer) limits of Kopparapu et al. (2014, ApJL 787, L29), a polynomial
 * in the star's temperature valid from 2,600 to 7,200 K (hotter stars use
 * the 7,200 K value).
 */
export function habitableZone(star: StarInfo): [number, number] {
  const t = Math.max(2600, Math.min(7200, star.temperatureK)) - 5780
  const flux = (s: number, a: number, b: number, c: number, d: number) =>
    s + a * t + b * t ** 2 + c * t ** 3 + d * t ** 4
  const inner = flux(1.107, 1.332e-4, 1.58e-8, -8.308e-12, -1.931e-15)
  const outer = flux(0.356, 6.171e-5, 1.698e-9, -3.198e-12, -5.575e-16)
  return [Math.sqrt(star.luminosity / inner), Math.sqrt(star.luminosity / outer)]
}

const G = 6.674e-11
const SUN_KG = 1.989e30
const EARTH_KG = 5.972e24
const AU_M = 1.496e11
/** How long tides would take to stop the planet's spin, years (Gladman et al. 1996). */
export function despinYears(p: WorldParams, star: StarInfo): number {
  // t = ω a⁶ I Q / (3 G M⋆² k₂ R⁵), with Earth's density (mass ∝ R³), moment of
  // inertia factor 0.33, tidal quality factor Q = 100 and Love number k₂ = 0.3.
  const radius = p.radiusEarths * EARTH_RADIUS_KM * 1000
  const mass = EARTH_KG * p.radiusEarths ** 3
  const omega = (2 * Math.PI) / (p.dayHours * 3600)
  const a = p.distanceAu * AU_M
  const inertia = 0.33 * mass * radius ** 2
  const seconds =
    (omega * a ** 6 * inertia * 100) / (3 * G * (star.mass * SUN_KG) ** 2 * 0.3 * radius ** 5)
  return seconds / 3.156e7
}
/** Age by which a world is judged locked or not, years (about the Earth's). */
const AGE_YEARS = 4.5e9

/**
 * Atmospheric circulation cells per hemisphere. The Hadley cell reaches
 * about 30° on Earth; it widens as rotation slows or the planet shrinks and
 * narrows with weaker gravity (Held & Hou 1980: width ∝ √g ÷ (Ω a)), and the
 * cells stack up to the pole, so slow or locked worlds have one, fast ones
 * several (as in models such as Kaspi & Showman 2015).
 */
export function circulationCells(p: WorldParams, gravity: number, locked: boolean): number {
  if (locked) return 1
  const hadley = (30 * (p.dayHours / 24) * Math.sqrt(gravity / 9.81)) / p.radiusEarths
  return Math.max(1, Math.min(7, Math.round(90 / hadley)))
}

export function derive(p: WorldParams): Derived {
  const star = STARS[p.star]
  const equilibriumK =
    (278.6 * Math.pow(star.luminosity, 0.25) * Math.pow(1 - ALBEDO, 0.25)) / Math.sqrt(p.distanceAu)
  const tidallyLocked = despinYears(p, star) < AGE_YEARS
  const gravity = 9.81 * p.radiusEarths
  return {
    star,
    radiusKm: p.radiusEarths * EARTH_RADIUS_KM,
    gravity,
    // Kepler's third law: P² = a³ / M (years, AU, solar masses).
    yearDays: 365.25 * Math.sqrt(Math.pow(p.distanceAu, 3) / star.mass),
    habitableZone: habitableZone(star),
    equilibriumK,
    meanTemperatureC: equilibriumK + GREENHOUSE_K[p.air] - 273.15,
    tidallyLocked,
    tectonics: p.radiusEarths < STAGNANT_LID_BELOW ? 'stagnant-lid' : 'plates',
    circulationCells: circulationCells(p, gravity, tidallyLocked),
    starApparentSize: star.radius / p.distanceAu,
  }
}
