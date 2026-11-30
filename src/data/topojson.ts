/**
 * Just enough TopoJSON for the borders (scripts/build-borders-data.ts writes
 * it): a layer's polygons as GeoJSON, and its shared edges, each once.
 * TopoJSON stores every edge a polygon shares with its neighbour once, as an
 * "arc", and polygons as lists of arcs; see github.com/topojson/topojson-specification.
 */
import type {
  Feature,
  FeatureCollection,
  MultiLineString,
  MultiPolygon,
  Polygon,
  Position,
} from 'geojson'

interface TopoPolygon<P> {
  type: 'Polygon'
  arcs: number[][]
  properties?: P
}
interface TopoMultiPolygon<P> {
  type: 'MultiPolygon'
  arcs: number[][][]
  properties?: P
}
type TopoGeometry<P> = TopoPolygon<P> | TopoMultiPolygon<P> | { type: null; properties?: P }

export interface Topology<P> {
  type: 'Topology'
  /** Present when coordinates are quantized: integers, each arc's points as deltas. */
  transform?: { scale: [number, number]; translate: [number, number] }
  arcs: Position[][]
  objects: Record<string, { type: 'GeometryCollection'; geometries: TopoGeometry<P>[] }>
}

/** The arcs as absolute coordinates. */
function decodeArcs(topology: Topology<unknown>): Position[][] {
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

/** An arc index from a ring: negative ones (~i) mean arc i backwards. */
const arcOf = (i: number) => (i < 0 ? ~i : i)

/** The polygons of one layer, with their properties. Geometries without shape are left out. */
export function topoFeatures<P>(
  topology: Topology<P>,
  name: string,
): FeatureCollection<Polygon | MultiPolygon, P> {
  const arcs = decodeArcs(topology)
  const ring = (indexes: number[]): Position[] => {
    const points: Position[] = []
    indexes.forEach((i, k) => {
      const arc = i < 0 ? [...arcs[~i]].reverse() : arcs[i]
      // Consecutive arcs share their end and start point.
      points.push(...(k === 0 ? arc : arc.slice(1)))
    })
    return points
  }
  const features: Feature<Polygon | MultiPolygon, P>[] = []
  for (const g of layer(topology, name)) {
    const properties = (g.properties ?? {}) as P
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

/**
 * The edges two different geometries of a layer share, each once, where
 * `keep(a, b)` (their properties) says so. Outer edges (coasts) are left out.
 */
export function topoSharedEdges<P>(
  topology: Topology<P>,
  name: string,
  keep: (a: P, b: P) => boolean,
): Feature<MultiLineString> {
  const arcs = decodeArcs(topology)
  const geometries = layer(topology, name)
  const users: number[][] = arcs.map(() => [])
  geometries.forEach((g, gi) => {
    if (g.type === null) return
    const rings = g.type === 'Polygon' ? g.arcs : g.arcs.flat()
    for (const r of rings) for (const i of r) users[arcOf(i)].push(gi)
  })
  const lines: Position[][] = []
  users.forEach((u, i) => {
    if (u.length !== 2 || u[0] === u[1]) return
    const [a, b] = u.map((gi) => (geometries[gi].properties ?? {}) as P)
    if (keep(a, b)) lines.push(arcs[i])
  })
  return {
    type: 'Feature',
    properties: {},
    geometry: { type: 'MultiLineString', coordinates: lines },
  }
}
