import type { Feature, FeatureCollection, MultiLineString, Point, Position } from 'geojson'
import type { LayerSpecification } from 'maplibre-gl'
import type { BorderSnapshot } from '../../data/borders'
import { colorIndex } from '../../data/borderSnapshots'
import {
  bbox,
  boxesOverlap,
  clipPart,
  inBox,
  labelPoint,
  partArea,
  polygonParts,
  type Box,
} from '../../lib/polygons'

/**
 * Muted tints for polities: a map wash, not data encoding, so 8 hues are
 * reused. The build picks one per polity that no neighbour shares.
 */
const TINTS = [
  '#c9a227',
  '#3f8f6b',
  '#b5533c',
  '#4f6fb3',
  '#8d5fa8',
  '#3e9aa8',
  '#a8794a',
  '#7c8f3a',
]

interface Polity {
  name: string
  /** Size of its largest part, which ranks labels (bigger first) and sizes them. */
  area: number
  /** Inside its largest part, as far from its edges as possible. */
  label: Position
  box: Box
  parts: { rings: Position[][]; box: Box }[]
}

export interface BorderMapData {
  /** Tinted polity areas. */
  areas: FeatureCollection
  /** Borders between polities, each once (coasts come from the base map). */
  outlines: FeatureCollection<MultiLineString>
  /** Named polities, for `borderLabels`. */
  polities: Polity[]
}

/**
 * Map data already worked out, per snapshot. The fetcher hands back the same
 * object while it holds a snapshot in memory, so sliding back to a year
 * already seen costs nothing.
 */
const computed = new WeakMap<BorderSnapshot, BorderMapData>()

/** What the map draws for a borders snapshot. Unclaimed land (no polity) is left blank. */
export function borderMapData(snapshot: BorderSnapshot): BorderMapData {
  const cached = computed.get(snapshot)
  if (cached) return cached
  const result = computeBorderMapData(snapshot)
  computed.set(snapshot, result)
  return result
}

function computeBorderMapData({ areas, lines }: BorderSnapshot): BorderMapData {
  const tinted: Feature[] = []
  const polities: Polity[] = []
  for (const f of areas.features) {
    const p = f.properties
    if (!p?.NAME || !f.geometry) continue
    tinted.push({
      type: 'Feature',
      geometry: f.geometry,
      properties: { tint: TINTS[p.COLOR ?? colorIndex(p.NAME)] },
    })
    const parts = polygonParts(f.geometry)
      .filter((rings) => rings[0]?.length >= 4)
      .map((rings) => ({ rings, box: bbox(rings[0]) }))
    if (!parts.length) continue
    // The build works out the label point and size; older files may lack them.
    let label: Position | undefined =
      p.LABEL_X !== undefined && p.LABEL_Y !== undefined ? [p.LABEL_X, p.LABEL_Y] : undefined
    let area = p.AREA
    if (!label || area === undefined) {
      const largest = parts
        .map((part) => ({ part, area: partArea(part.rings) }))
        .reduce((a, b) => (b.area > a.area ? b : a))
      label ??= labelPoint(largest.part.rings)
      area ??= largest.area
    }
    const box: Box = [
      Math.min(...parts.map((q) => q.box[0])),
      Math.min(...parts.map((q) => q.box[1])),
      Math.max(...parts.map((q) => q.box[2])),
      Math.max(...parts.map((q) => q.box[3])),
    ]
    polities.push({ name: p.NAME, area, label, box, parts })
  }
  return {
    areas: { type: 'FeatureCollection', features: tinted },
    outlines: { type: 'FeatureCollection', features: [lines] },
    polities,
  }
}

/**
 * Scripts the map's font has no glyphs for, which would show as gaps:
 * Canadian Aboriginal syllabics, and anything outside the Basic Multilingual
 * Plane (Osage, for one). The rest of the name is kept.
 */
const NO_GLYPHS = /[᐀-ᙿᢰ-᣿\u{10000}-\u{10FFFF}]/gu

/** A polity's name as the map can draw it, tidied where unsupported script was taken out. */
export function labelText(name: string): string {
  return name
    .replace(NO_GLYPHS, '')
    .replace(/\(\s*[/,;·]?\s*/g, '(')
    .replace(/\s*[/,;·]?\s*\)/g, ')')
    .replace(/\(\)/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\(([^()]*)\)$/, '$1')
}

/**
 * How big a polity's name is drawn, 0–1, on a log scale of its size (square
 * degrees): a city state (~0.1) is 0, France (~45) about 0.7, an empire of
 * 500 or more 1.
 */
export function labelWeight(area: number): number {
  return Math.min(1, Math.max(0, Math.log10(area * 10) / Math.log10(5000)))
}

/**
 * One label per polity, at its centre. Given the visible area (one box, or
 * two either side of the antimeridian), a polity whose centre is off screen
 * is labelled at the centre of its largest visible piece instead, so a large
 * empire filling the view still shows its name.
 */
export function borderLabels(polities: Polity[], view: Box[] | null): FeatureCollection<Point> {
  const features = polities.flatMap((p): Feature<Point>[] => {
    let at = p.label
    const near = view?.filter((b) => boxesOverlap(p.box, b)) ?? []
    if (near.length && !view!.some((b) => inBox(at, b))) {
      let best: Position[][] | null = null
      let bestArea = 0
      for (const box of near) {
        for (const part of p.parts) {
          if (!boxesOverlap(part.box, box)) continue
          const clipped = clipPart(part.rings, box)
          const area = clipped ? partArea(clipped) : 0
          if (clipped && area > bestArea) [best, bestArea] = [clipped, area]
        }
      }
      if (best) at = labelPoint(best)
    }
    const name = labelText(p.name)
    if (!name) return []
    return [
      {
        type: 'Feature',
        geometry: { type: 'Point', coordinates: at },
        properties: { name, area: p.area, weight: labelWeight(p.area) },
      },
    ]
  })
  return { type: 'FeatureCollection', features }
}

/**
 * The base map's modern borders and country/state names, hidden while
 * historical borders are shown so the two don't mix. (Layer ids are the
 * OpenFreeMap Liberty style's.)
 */
export function isModernBorder(layer: LayerSpecification): boolean {
  if ('source-layer' in layer && layer['source-layer'] === 'boundary') return true
  return /^label_(country|state)/.test(layer.id)
}
