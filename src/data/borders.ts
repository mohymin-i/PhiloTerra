/**
 * Historical world borders from the historical-basemaps project
 * (github.com/aourednik/historical-basemaps, GPL-3.0), served free by the
 * jsDelivr CDN. Snapshots exist for selected years; the slider shows the
 * latest snapshot at or before its year.
 */
import type { Feature, FeatureCollection, MultiPolygon, Polygon, Position } from 'geojson'
import { DAY, fetchJson } from '../lib/fetcher'

const BASE = 'https://cdn.jsdelivr.net/gh/aourednik/historical-basemaps@master/geojson'

/** Snapshot file suffixes; "bcN" is N BCE (astronomical year 1 − N). */
const SNAPSHOTS = [
  'bc123000', 'bc10000', 'bc8000', 'bc5000', 'bc4000', 'bc3000', 'bc2000', 'bc1500',
  'bc1000', 'bc700', 'bc500', 'bc400', 'bc323', 'bc300', 'bc200', 'bc100', 'bc1',
  '100', '200', '300', '400', '500', '600', '700', '800', '900', '1000', '1100', '1200',
  '1279', '1300', '1400', '1492', '1500', '1530', '1600', '1650', '1700', '1715', '1783',
  '1800', '1815', '1878', '1880', '1900', '1914', '1920', '1930', '1938', '1945', '1960',
  '1994', '2000', '2010',
] // prettier-ignore

export function snapshotYear(name: string): number {
  return name.startsWith('bc') ? 1 - Number(name.slice(2)) : Number(name)
}

/** The snapshot to show for a year, or null before the earliest one. */
export function snapshotFor(year: number): string | null {
  let best: string | null = null
  for (const s of SNAPSHOTS) if (snapshotYear(s) <= year) best = s
  return best
}

export interface BorderProps {
  NAME: string | null
  SUBJECTO?: string | null
  PARTOF?: string | null
  /** 1 = approximate, 2 = moderately precise, 3 = precise (per the dataset). */
  BORDERPRECISION?: number | null
}

export type Borders = FeatureCollection<Polygon | MultiPolygon, BorderProps>

export function loadBorders(snapshot: string): Promise<Borders> {
  // Snapshots never change: cache for a year.
  return fetchJson<Borders>(`${BASE}/world_${snapshot}.geojson`, { ttlMs: 365 * DAY })
}

function inRing(lon: number, lat: number, ring: Position[]): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]
    const [xj, yj] = ring[j]
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

function inPolygon(lon: number, lat: number, rings: Position[][]): boolean {
  if (!rings.length || !inRing(lon, lat, rings[0])) return false
  return !rings.slice(1).some((hole) => inRing(lon, lat, hole))
}

/** The polity containing a point, if any. */
export function borderAt(
  borders: Borders,
  lat: number,
  lon: number,
): Feature<Polygon | MultiPolygon, BorderProps> | null {
  for (const f of borders.features) {
    const g = f.geometry
    if (!g) continue
    const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates
    if (polys.some((p) => inPolygon(lon, lat, p))) return f
  }
  return null
}

/** Stable colour index (0–7) per polity name, so neighbours usually differ. */
export function colorIndex(name: string | null | undefined): number {
  let h = 0
  for (const ch of name ?? '') h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return h % 8
}
