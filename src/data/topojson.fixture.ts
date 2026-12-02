import type { BorderTopology } from './borders'

/**
 * Two unit squares side by side, as the borders build writes them for two
 * periods: A (a MultiPolygon) and B from year 0, with the border between
 * them; from year 10 one polity, AB, covering both, with no border. Plus a
 * polity with no shape. Coordinates are quantized at 0.5° and each arc's
 * points delta-encoded, as mapshaper writes them.
 *
 *   arc 0: the A|B border (1,0)→(1,1)    arc 1: A's other edges
 *   arc 2: B's east edge (2,0)→(2,1)     arcs 3, 4: B's top and bottom
 */
export const twoSquares: BorderTopology = {
  type: 'Topology',
  transform: { scale: [0.5, 0.5], translate: [0, 0] },
  arcs: [
    [[2, 0], [0, 2]],
    [[2, 2], [-2, 0], [0, -2], [2, 0]],
    [[4, 0], [0, 2]],
    [[4, 2], [-2, 0]],
    [[2, 0], [2, 0]],
  ],
  objects: {
    polities: {
      type: 'GeometryCollection',
      geometries: [
        { type: 'MultiPolygon', arcs: [[[1, 0]]], properties: polity('A', 3, 0, 10) },
        // ~0 (−1) is arc 0 backwards.
        { type: 'Polygon', arcs: [[4, 2, 3, -1]], properties: { ...polity('B', 5, 0, 10), PARTOF: [{ name: 'A', wiki: 'A' }] } },
        { type: 'Polygon', arcs: [[1, 4, 2, 3]], properties: polity('AB', 1, 10, 20) },
        { type: null, properties: polity('Ghost', 0, 0, 20) },
      ],
    },
    lines: {
      type: 'GeometryCollection',
      geometries: [{ type: 'MultiLineString', arcs: [[0]], properties: { FROM: 0, UNTIL: 10 } }],
    },
  },
} // prettier-ignore

function polity(NAME: string, COLOR: number, FROM: number, UNTIL: number) {
  return { NAME, WIKI: NAME, SPAN: [FROM, UNTIL] as [number, number], FROM, UNTIL, COLOR, LABEL_X: 0.5, LABEL_Y: 0.5, AREA: 1 } // prettier-ignore
}
