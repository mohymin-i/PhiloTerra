/**
 * Self-hosted star catalog (HYG v4.1, CC BY-SA 4.0) and constellation figures
 * (d3-celestial, BSD-3), built by scripts/build-sky-data.ts.
 */
import { DAY, fetchJson } from '../lib/fetcher'

export interface Star {
  /** J2000 right ascension and declination, degrees. */
  ra: number
  dec: number
  mag: number
  /** B−V colour index. */
  ci: number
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

type StarRow = [number, number, number, number, number, number, string]
type ConstellationRow = [string, string, number[][]]

function url(path: string) {
  return new URL(`${import.meta.env.BASE_URL}data/sky/${path}`, window.location.href).href
}

let catalog: Promise<Catalog> | null = null

export function loadCatalog(): Promise<Catalog> {
  catalog ??= Promise.all([
    fetchJson<StarRow[]>(url('stars.json'), { ttlMs: 365 * DAY }),
    fetchJson<ConstellationRow[]>(url('constellations.json'), { ttlMs: 365 * DAY }),
  ]).then(([stars, cons]) => ({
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
  }))
  catalog.catch(() => {
    catalog = null
  })
  return catalog
}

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

/** Approximate star colour from the B−V index (blue-white to orange-red). */
export function starColor(ci: number): string {
  const stops: [number, [number, number, number]][] = [
    [-0.3, [155, 176, 255]],
    [0, [202, 216, 255]],
    [0.3, [248, 247, 255]],
    [0.6, [255, 244, 234]],
    [1.0, [255, 210, 161]],
    [1.5, [255, 180, 120]],
    [2.0, [255, 150, 100]],
  ]
  const c = Math.min(2, Math.max(-0.3, ci))
  for (let i = 1; i < stops.length; i++) {
    const [c0, a] = stops[i - 1]
    const [c1, b] = stops[i]
    if (c <= c1) {
      const k = (c - c0) / (c1 - c0)
      const mix = a.map((v, j) => Math.round(v + (b[j] - v) * k))
      return `rgb(${mix[0]},${mix[1]},${mix[2]})`
    }
  }
  return 'rgb(255,150,100)'
}
