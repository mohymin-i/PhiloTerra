/**
 * Just enough TopoJSON for the borders (scripts/build-borders-data.ts writes
 * it): a layer's polygons or lines as GeoJSON. TopoJSON stores every edge
 * that shapes share once, as an "arc", and shapes as lists of arcs; see
 * github.com/topojson/topojson-specification.
 */
import type {
  Feature,
  FeatureCollection,
  MultiLineString,
  MultiPolygon,
  Polygon,
  Position,
} from 'geojson'

type TopoGeometry<P> = { properties?: P } & (
  | { type: 'Polygon'; arcs: number[][] }
  | { type: 'MultiPolygon'; arcs: number[][][] }
  | { type: 'LineString'; arcs: number[] }
  | { type: 'MultiLineString'; arcs: number[][] }
  | { type: null }
)

export interface Topology<P> {
  type: 'Topology'
  /** Present when coordinates are quantized: integers, each arc's points as deltas. */
  transform?: { scale: [number, number]; translate: [number, number] }
  arcs: Position[][]
  objects: Record<string, { type: 'GeometryCollection'; geometries: TopoGeometry<P>[] }>
}

/** The arcs as absolute coordinates. */
export function decodeArcs(topology: Topology<unknown>): Position[][] {
  const t = topology.transform
  if (!t) return topology.arcs
  const [sx, sy] = t.scale
  const [tx, ty] = t.translate
  return topology.arcs.map((arc) => {
    let x = 0
    let y = 0
    return arc.map(([dx, dy]) => {
      x += dx
      y += dy
      return [x * sx + tx, y * sy + ty]
    })
  })
}

/** A layer's geometries; a topology without it is an error, not an empty map. */
function layer<P>(topology: Topology<P>, name: string) {
  const object = topology.objects[name]
  if (object?.type !== 'GeometryCollection') {
    throw new Error(`TopoJSON has no "${name}" layer`)
  }
  return object.geometries
}

/** Arcs joined end to start into one path; negative indexes (~i) mean arc i backwards. */
function joinArcs(arcs: Position[][], indexes: number[]): Position[] {
  const points: Position[] = []
  indexes.forEach((i, k) => {
    const arc = i < 0 ? [...arcs[~i]].reverse() : arcs[i]
    // Consecutive arcs share their end and start point.
    points.push(...(k === 0 ? arc : arc.slice(1)))
  })
  return points
}

interface Options<P> {
  /** Arcs already decoded (and perhaps smoothed), shared by every call on this topology. */
  arcs?: Position[][]
  /** Which geometries to read, by their properties. */
  keep?: (properties: P) => boolean
}

/** The polygons of one layer, with their properties. Geometries without shape are left out. */
export function topoFeatures<P>(
  topology: Topology<P>,
  name: string,
  { arcs = decodeArcs(topology), keep = () => true }: Options<P> = {},
): FeatureCollection<Polygon | MultiPolygon, P> {
  const ring = (indexes: number[]) => joinArcs(arcs, indexes)
  const features: Feature<Polygon | MultiPolygon, P>[] = []
  for (const g of layer(topology, name)) {
    const properties = (g.properties ?? {}) as P
    if (!keep(properties)) continue
    if (g.type === 'Polygon') {
      features.push({
        type: 'Feature',
        properties,
        geometry: { type: 'Polygon', coordinates: g.arcs.map(ring) },
      })
    } else if (g.type === 'MultiPolygon') {
      const coordinates = g.arcs.map((rings) => rings.map(ring))
      features.push({
        type: 'Feature',
        properties,
        geometry: { type: 'MultiPolygon', coordinates },
      })
    }
  }
  return { type: 'FeatureCollection', features }
}

/** The lines of one layer (those `keep` picks), together as one feature. */
export function topoLines<P>(
  topology: Topology<P>,
  name: string,
  { arcs = decodeArcs(topology), keep = () => true }: Options<P> = {},
): Feature<MultiLineString> {
  const lines: Position[][] = []
  for (const g of layer(topology, name)) {
    if (!keep((g.properties ?? {}) as P)) continue
    if (g.type === 'LineString') lines.push(joinArcs(arcs, g.arcs))
    else if (g.type === 'MultiLineString') for (const l of g.arcs) lines.push(joinArcs(arcs, l))
  }
  return {
    type: 'Feature',
    properties: {},
    geometry: { type: 'MultiLineString', coordinates: lines },
  }
}

/**
 * A path with its corners cut (Chaikin 1974): each round puts two points on
 * every segment, a quarter of the way in from each end, which converges on a
 * smooth curve through the middle of the original's segments. The ends stay
 * put, even where a path loops back to its start: that is where it meets
 * the paths next to it.
 */
export function smoothPath(points: Position[], rounds: number): Position[] {
  let path = points
  for (let r = 0; r < rounds && path.length > 2; r++) {
    const next: Position[] = [path[0]]
    for (let i = 0; i + 1 < path.length; i++) {
      const [ax, ay] = path[i]
      const [bx, by] = path[i + 1]
      next.push([0.75 * ax + 0.25 * bx, 0.75 * ay + 0.25 * by])
      next.push([0.25 * ax + 0.75 * bx, 0.25 * ay + 0.75 * by])
    }
    next.push(path.at(-1)!)
    path = next
  }
  return path
}
