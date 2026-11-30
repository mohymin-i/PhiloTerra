/**
 * Historical world borders, self-hosted in public/data/borders/: the
 * historical-basemaps maps (github.com/aourednik/historical-basemaps,
 * GPL-3.0) cleaned into a mosaic without overlaps or slivers by
 * scripts/build-borders-data.ts. Snapshots exist for selected years; the
 * slider shows the latest snapshot at or before its year.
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
import { dataUrl } from '../lib/selfHosted'
import { BORDER_SNAPSHOTS, snapshotYear } from './borderSnapshots'
import { topoFeatures, topoSharedEdges, type Topology } from './topojson'

export { snapshotYear }

/** The snapshot to show for a year, or null before the earliest one. */
export function snapshotFor(year: number): string | null {
  let best: string | null = null
  for (const s of BORDER_SNAPSHOTS) if (snapshotYear(s) <= year) best = s
  return best
}

export interface BorderProps {
  /** The polity, or null for land no polity held. */
  NAME: string | null
  SUBJECTO?: string | null
  PARTOF?: string | null
  /** 1 = approximate, 2 = moderately precise, 3 = precise (per the dataset). */
  BORDERPRECISION?: number | null
  /** Tint index (0–7) that no neighbour shares. */
  COLOR?: number
  /** Where the name goes: the pole of inaccessibility of the largest piece. */
  LABEL_X?: number
  LABEL_Y?: number
  /** Size of the largest piece (square degrees at its latitude), to rank labels. */
  AREA?: number
}

export type Borders = FeatureCollection<Polygon | MultiPolygon, BorderProps>

export interface BorderSnapshot {
  /** One feature per polity (and one for unclaimed land), fitting together without overlaps. */
  areas: Borders
  /**
   * Every border between two different polities (or a polity and unclaimed
   * land), each drawn once. Coasts are left to the base map's water.
   */
  lines: Feature<MultiLineString>
}

/** The polities' layer in each file. */
const LAYER = 'polities'

/** A snapshot from its TopoJSON. */
export function decodeBorders(topology: Topology<BorderProps>): BorderSnapshot {
  return {
    areas: topoFeatures(topology, LAYER),
    lines: topoSharedEdges(topology, LAYER, (a, b) => (a.NAME ?? null) !== (b.NAME ?? null)),
  }
}

/** Decoded once per file the fetcher holds, so the panel and the map share one copy. */
const decoded = new WeakMap<Topology<BorderProps>, BorderSnapshot>()

export async function loadBorders(snapshot: string): Promise<BorderSnapshot> {
  const topology = await fetchJson<Topology<BorderProps>>(dataUrl(`borders/${snapshot}.json`), {
    ttlMs: 30 * DAY,
  })
  let result = decoded.get(topology)
  if (!result) {
    result = decodeBorders(topology)
    decoded.set(topology, result)
  }
  return result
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
