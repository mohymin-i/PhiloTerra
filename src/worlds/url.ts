/**
 * A world in a link: `w=1_Cthonia_G_1_1_24_23.4_71_earth_12` (format
 * version, then seed, star, distance in AU, radius in Earth radii, day in
 * hours, tilt, water %, atmosphere, plates), with `_lifeless` after that
 * when its life is switched off. The params rebuild the world exactly, so a
 * link is all it takes to share one. A malformed or
 * out-of-range link is refused rather than quietly "fixed".
 */
import {
  ATMOSPHERES,
  LIFELESS,
  RANGES,
  SEED_PATTERN,
  STAR_TYPES,
  type Atmosphere,
  type StarType,
  type WorldParams,
} from './params'

const VERSION = '1'

/** A number without trailing zeros: 1, 23.4, 0.05. */
const num = (v: number) => String(Number(v.toFixed(3)))

export function encodeWorld(p: WorldParams): string {
  return [
    VERSION,
    p.seed,
    p.star,
    num(p.distanceAu),
    num(p.radiusEarths),
    num(p.dayHours),
    num(p.tiltDeg),
    num(p.waterPct),
    p.air,
    String(p.plates),
    ...(p.life ? [] : [LIFELESS]),
  ].join('_')
}

/** The hash of a link to a world: nothing but the world. */
export const worldLinkHash = (p: WorldParams): string => `#w=${encodeWorld(p)}`

export type DecodedWorld = { params: WorldParams } | { error: string }

function inRange(name: keyof typeof RANGES, raw: string): number | null {
  if (!/^\d+(\.\d+)?$/.test(raw)) return null
  const v = Number(raw)
  const [min, max] = RANGES[name]
  return v >= min && v <= max ? v : null
}

export function decodeWorld(value: string): DecodedWorld {
  const parts = value.split('_')
  if (parts[0] !== VERSION || parts.length < 10 || parts.length > 11) {
    return { error: 'unknown format' }
  }
  const [, seed, star, au, radius, day, tilt, water, air, plates, lifeless] = parts
  if (lifeless !== undefined && lifeless !== LIFELESS) return { error: 'unknown format' }
  if (!SEED_PATTERN.test(seed)) return { error: 'bad name' }
  if (!STAR_TYPES.includes(star as StarType)) return { error: 'bad star type' }
  if (!ATMOSPHERES.includes(air as Atmosphere)) return { error: 'bad atmosphere' }
  const params = {
    seed,
    star: star as StarType,
    distanceAu: inRange('distanceAu', au),
    radiusEarths: inRange('radiusEarths', radius),
    dayHours: inRange('dayHours', day),
    tiltDeg: inRange('tiltDeg', tilt),
    waterPct: inRange('waterPct', water),
    air: air as Atmosphere,
    plates: /^\d+$/.test(plates) ? inRange('plates', plates) : null,
    life: lifeless === undefined,
  }
  for (const [key, v] of Object.entries(params)) {
    if (v === null) return { error: `bad ${key}` }
  }
  return { params: params as WorldParams }
}

/** The world in a URL hash, if it has one: params, a refusal, or null for none. */
export function worldFromHash(hash: string): DecodedWorld | null {
  const value = new URLSearchParams(hash.replace(/^#/, '')).get('w')
  return value === null ? null : decodeWorld(value)
}
