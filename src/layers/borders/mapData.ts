import type { Feature, FeatureCollection, MultiLineString, Point, Position } from 'geojson'
import type { LayerSpecification } from 'maplibre-gl'
import { colorIndex, type Borders } from '../../data/borders'
import {
  bbox,
  boxesOverlap,
  clipPart,
  inBox,
  labelPoint,
  outlineLines,
  partArea,
  polygonParts,
  type Box,
} from '../../lib/polygons'

/** Muted tints for polities: a map wash, not data encoding, so 8 hues are reused. */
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
  /** Size of its largest part, which ranks labels (bigger first). */
  area: number
  /** Inside its largest part. */
  label: Position
  box: Box
  parts: { rings: Position[][]; box: Box }[]
}

export interface BorderMapData {
  /** Tinted polity areas. */
  areas: FeatureCollection
  /** Polity outlines, without the seams where the data splits polygons at ±180°. */
  outlines: FeatureCollection<MultiLineString>
  /** Named polities, for `borderLabels`. */
  polities: Polity[]
}

/** What the map draws for a borders snapshot. Unnamed areas (no polity) are left blank. */
export function borderMapData(borders: Borders): BorderMapData {
  const areas: Feature[] = []
  const outlines: Feature<MultiLineString>[] = []
  // A polity can be several features (e.g. split at the antimeridian): gather them by name.
  const byName = new Map<string, Polity['parts']>()
  for (const f of borders.features) {
    const name = f.properties?.NAME
    if (!name || !f.geometry) continue
    areas.push({
      type: 'Feature',
      geometry: f.geometry,
      properties: { tint: TINTS[colorIndex(name)] },
    })
    outlines.push({
      type: 'Feature',
      geometry: { type: 'MultiLineString', coordinates: outlineLines(f.geometry) },
      properties: {},
    })
    const parts = byName.get(name) ?? []
    for (const rings of polygonParts(f.geometry)) {
      if (rings[0]?.length >= 4) parts.push({ rings, box: bbox(rings[0]) })
    }
    byName.set(name, parts)
  }
  const polities = [...byName].flatMap(([name, parts]): Polity[] => {
    if (!parts.length) return []
    const sized = parts.map((p) => ({ p, area: partArea(p.rings) }))
    const largest = sized.reduce((a, b) => (b.area > a.area ? b : a))
    const box: Box = [
      Math.min(...parts.map((p) => p.box[0])),
      Math.min(...parts.map((p) => p.box[1])),
      Math.max(...parts.map((p) => p.box[2])),
      Math.max(...parts.map((p) => p.box[3])),
    ]
    return [{ name, area: largest.area, label: labelPoint(largest.p.rings), box, parts }]
  })
  return {
    areas: { type: 'FeatureCollection', features: areas },
    outlines: { type: 'FeatureCollection', features: outlines },
    polities,
  }
}

/**
 * One label per polity. Given the visible area (one box, or two either side
 * of the antimeridian), a polity whose usual label
 * point is off screen is labelled inside its largest visible piece instead,
 * so a large empire filling the view still shows its name.
 */
export function borderLabels(polities: Polity[], view: Box[] | null): FeatureCollection<Point> {
  const features = polities.map((p): Feature<Point> => {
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
    return {
      type: 'Feature',
      geometry: { type: 'Point', coordinates: at },
      // The map's font has no glyphs outside the Basic Multilingual Plane.
      properties: { name: p.name.replace(/[\u{10000}-\u{10FFFF}]/gu, ''), area: p.area },
    }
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
