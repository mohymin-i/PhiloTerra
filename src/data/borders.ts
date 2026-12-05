/**
 * Historical world borders, self-hosted in public/data/borders/: Cliopatria,
 * the Seshat Global History Databank's map of the world's states from
 * 3400 BCE (Bennett et al. 2025, CC BY 4.0), cleaned by
 * scripts/build-borders-data.ts into one mosaic for each period in which no
 * border changes. Each file holds a run of consecutive periods
 * (borderPeriods.ts, written by the build).
 */
import type {
  Feature,
  FeatureCollection,
  MultiLineString,
  MultiPolygon,
  Polygon,
  Position,
} from 'geojson'
import { DAY, fetchJson } from '../lib/fetcher'
import { EARTH_RADIUS_KM, wrapLongitude } from '../lib/geo'
import { clamp } from '../lib/math'
import { inRing, polygonParts } from '../lib/polygons'
import { dataUrl } from '../lib/selfHosted'
import { BORDER_FILES, BORDER_PERIODS, BORDERS_END } from './borderPeriods'
import { borderFileName } from './bordersShared'
import { decodeArcs, smoothPath, topoFeatures, topoLines, type Topology } from './topojson'

/** The first year with border maps (3400 BCE). */
export const BORDERS_START = BORDER_PERIODS[0]
export { BORDERS_END }

/** The last of the sorted `starts` at or before `year` (the list's first is at or before it). */
function lastAtOrBefore(starts: readonly number[], year: number): number {
  let lo = 0
  let hi = starts.length - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (starts[mid] <= year) lo = mid
    else hi = mid - 1
  }
  return starts[lo]
}

/**
 * The period of unchanged borders a year falls in (the year it starts), or
 * null before the first map and from BORDERS_END, when the base map's
 * modern borders take over.
 */
export function periodFor(year: number): number | null {
  if (!(year >= BORDERS_START && year < BORDERS_END)) return null
  return lastAtOrBefore(BORDER_PERIODS, year)
}

/** The file a period is in. */
export function borderFile(period: number): string {
  return borderFileName(lastAtOrBefore(BORDER_FILES, period))
}

/** The years (astronomical) a feature holds for: from FROM to just before UNTIL. */
interface Span {
  FROM: number
  UNTIL: number
}

export interface BorderProps extends Span {
  NAME: string
  /** Its English Wikipedia article's title. */
  WIKI: string | null
  /** The empires, kingdoms or confederations it was part of: its own first, then theirs. */
  PARTOF?: { name: string; wiki: string | null }[]
  /** Its alliances and nominal overlords, e.g. "Seleucid Empire nominally subject to Roman Republic". */
  TIES?: string[]
  /** The time these borders hold for, as decimal astronomical years (just before the second). */
  SPAN: [number, number]
  /** Tint index (0–7) that no neighbour shares. */
  COLOR: number
  /** Where the name goes: the pole of inaccessibility of the largest piece. */
  LABEL_X: number
  LABEL_Y: number
  /** Size of the largest piece (square degrees at its latitude), to rank labels. */
  AREA: number
}

export type Borders = FeatureCollection<Polygon | MultiPolygon, BorderProps>

export interface BorderSnapshot {
  /** One feature per polity, fitting together without overlaps; land no polity held is left out. */
  areas: Borders
  /**
   * Every border between two polities, or a polity and land no polity held,
   * each once. Coasts are left to the base map's water.
   */
  lines: Feature<MultiLineString>
}

/** The polities' layer holds BorderProps, the lines' layer only their years. */
export type BorderTopology = Topology<BorderProps | Span>

/**
 * Rounds of corner cutting for each border. Cliopatria's borders are traced
 * from ~7 km pixels and keep their steps; two rounds round them off, only
 * cutting corners, so a border never moves outside its traced line's bends.
 */
const SMOOTHING = 2

/** A file's reader: the borders of any period it holds, each worked out once. */
export function readBorderFile(topology: BorderTopology): (period: number) => BorderSnapshot {
  // Polities and lines share the arcs, so they stay in step after smoothing.
  const arcs = decodeArcs(topology).map((arc) => smoothPath(arc, SMOOTHING))
  const periods = new Map<number, BorderSnapshot>()
  return (period) => {
    let snapshot = periods.get(period)
    if (!snapshot) {
      const keep = (p: Span) => p.FROM <= period && period < p.UNTIL
      snapshot = {
        areas: topoFeatures(topology, 'polities', { arcs, keep }) as Borders,
        lines: topoLines(topology, 'lines', { arcs, keep }),
      }
      periods.set(period, snapshot)
    }
    return snapshot
  }
}

/** Read once per file the fetcher holds, so the panel and the map share one copy. */
const readers = new WeakMap<BorderTopology, (period: number) => BorderSnapshot>()

export async function loadBorders(period: number): Promise<BorderSnapshot> {
  const topology = await fetchJson<BorderTopology>(dataUrl(`borders/${borderFile(period)}.json`), {
    ttlMs: 30 * DAY,
  })
  let read = readers.get(topology)
  if (!read) {
    read = readBorderFile(topology)
    readers.set(topology, read)
  }
  return read(period)
}

function inPolygon(lon: number, lat: number, rings: Position[][]): boolean {
  if (!rings.length || !inRing(lon, lat, rings[0])) return false
  return !rings.slice(1).some((hole) => inRing(lon, lat, hole))
}

/**
 * How far from a polity's coast a point still counts as in it, km. Coasts were
 * traced from ~7 km pixels, so a harbour town can lie just off its own state.
 */
const COAST_KM = 15
const KM_PER_DEGREE = (EARTH_RADIUS_KM * Math.PI) / 180

/** Distance, km, from a point to the nearest of these outlines' segments (flat, so near the point only). */
function distanceTo(outlines: Position[][], lat: number, lon: number): number {
  const kmPerLon = KM_PER_DEGREE * Math.cos((lat * Math.PI) / 180)
  let nearest = Infinity
  for (const line of outlines) {
    for (let i = 1; i < line.length; i++) {
      const ax = wrapLongitude(line[i - 1][0] - lon) * kmPerLon
      const ay = (line[i - 1][1] - lat) * KM_PER_DEGREE
      const dx = (line[i][0] - line[i - 1][0]) * kmPerLon
      const dy = (line[i][1] - line[i - 1][1]) * KM_PER_DEGREE
      const length = dx * dx + dy * dy
      const t = length ? clamp(-(ax * dx + ay * dy) / length, 0, 1) : 0
      nearest = Math.min(nearest, Math.hypot(ax + t * dx, ay + t * dy))
    }
  }
  return nearest
}

/**
 * The polity a point is in, if any; for a point in none, the one whose coast
 * is within COAST_KM, unless a border with unclaimed land is as near (the
 * point is then beyond the border, not off the coast).
 */
export function borderAt(
  { areas, lines }: BorderSnapshot,
  lat: number,
  lon: number,
): Feature<Polygon | MultiPolygon, BorderProps> | null {
  const inside = areas.features.find(
    (f) => f.geometry && polygonParts(f.geometry).some((p) => inPolygon(lon, lat, p)),
  )
  if (inside) return inside
  let best: { feature: (typeof areas.features)[number]; km: number } | null = null
  for (const feature of areas.features) {
    if (!feature.geometry) continue
    const km = distanceTo(polygonParts(feature.geometry).flat(), lat, lon)
    if (km <= COAST_KM && (!best || km < best.km)) best = { feature, km }
  }
  // Borders share their points with the polities' outlines, so "as near" is exact but for rounding.
  if (!best || distanceTo(lines.geometry.coordinates, lat, lon) <= best.km + 0.01) return null
  return best.feature
}
