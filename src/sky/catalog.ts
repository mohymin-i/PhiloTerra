/**
 * Self-hosted star catalog (HYG v4.1, CC BY-SA 4.0) and constellation figures
 * (d3-celestial, BSD-3), built by scripts/build-sky-data.ts.
 */
import { DAY, fetchJson } from '../lib/fetcher'
import { rgbRamp } from '../lib/math'
import { dataUrl, loadOnce } from '../lib/selfHosted'

/** The faintest magnitude in the catalog (MAG_LIMIT in scripts/build-sky-data.ts). */
export const FAINTEST_STAR = 6.5

export interface Star {
  /** J2000 right ascension and declination, degrees. */
  ra: number
  dec: number
  mag: number
  /** B−V colour index; null where the catalog has none. */
  ci: number | null
  /** Proper motion, mas/yr (RA component includes cos dec). */
  pmra: number
  pmdec: number
  name: string
}

export interface Constellation {
  id: string
  name: string
  /** Polylines as indices into the star array. */
  lines: number[][]
}

export interface Catalog {
  stars: Star[]
  constellations: Constellation[]
}

type StarRow = [number, number, number, number | null, number, number, string]
type ConstellationRow = [string, string, number[][]]

export const loadCatalog = loadOnce(async (): Promise<Catalog> => {
  const [stars, cons] = await Promise.all([
    fetchJson<StarRow[]>(dataUrl('sky/stars.json'), { ttlMs: 365 * DAY }),
    fetchJson<ConstellationRow[]>(dataUrl('sky/constellations.json'), { ttlMs: 365 * DAY }),
  ])
  return {
    stars: stars.map(([ra, dec, mag, ci, pmra, pmdec, name]) => ({
      ra,
      dec,
      mag,
      ci,
      pmra,
      pmdec,
      name,
    })),
    constellations: cons.map(([id, name, lines]) => ({ id, name, lines })),
  }
})

/**
 * J2000 unit vector of a star, moved by its proper motion over `years`.
 * Linear proper motion is a fine approximation for a few thousand years.
 */
export function starVector(s: Star, years: number): [number, number, number] {
  const mas = Math.PI / (180 * 3600 * 1000)
  const dec = (s.dec * Math.PI) / 180 + s.pmdec * mas * years
  const cosDec = Math.cos((s.dec * Math.PI) / 180) || 1e-9
  const ra = (s.ra * Math.PI) / 180 + (s.pmra * mas * years) / cosDec
  return [Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec)]
}

/** Approximate star colour from the B−V index (blue-white to orange-red); white without one. */
export function starColor(ci: number | null): string {
  return ci === null ? 'rgb(255,255,255)' : colorForIndex(ci)
}

const colorForIndex = rgbRamp([
  [-0.3, [155, 176, 255]],
  [0, [202, 216, 255]],
  [0.3, [248, 247, 255]],
  [0.6, [255, 244, 234]],
  [1.0, [255, 210, 161]],
  [1.5, [255, 180, 120]],
  [2.0, [255, 150, 100]],
])
