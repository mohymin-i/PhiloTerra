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
import { inRing } from '../lib/polygons'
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
  /** The years Cliopatria gives these borders for (astronomical; the second is the year after). */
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
