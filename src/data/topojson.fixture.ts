import type { BorderProps } from './borders'
import type { Topology } from './topojson'

/**
 * Three unit squares in a row: A (a MultiPolygon), B, and unclaimed land
 * (NAME null), plus a polity with no shape. Coordinates are quantized at
 * 0.5° and each arc's points delta-encoded, as mapshaper writes them.
 *
 *   arc 0: A|B edge (1,0)→(1,1)      arc 1: A's outer edges
 *   arc 2: B|land edge (2,0)→(2,1)   arcs 3, 4: B's top and bottom
 *   arc 5: the land's outer edges
 */
export const threeSquares: Topology<BorderProps> = {
  type: 'Topology',
  transform: { scale: [0.5, 0.5], translate: [0, 0] },
  arcs: [
    [[2, 0], [0, 2]],
    [[2, 2], [-2, 0], [0, -2], [2, 0]],
    [[4, 0], [0, 2]],
    [[4, 2], [-2, 0]],
    [[2, 0], [2, 0]],
    [[4, 0], [2, 0], [0, 2], [-2, 0]],
  ],
  objects: {
    polities: {
      type: 'GeometryCollection',
      geometries: [
        { type: 'MultiPolygon', arcs: [[[1, 0]]], properties: { NAME: 'A', COLOR: 3, LABEL_X: 0.5, LABEL_Y: 0.5, AREA: 1 } },
        // ~0 (−1) is arc 0 backwards.
        { type: 'Polygon', arcs: [[4, 2, 3, -1]], properties: { NAME: 'B', SUBJECTO: 'A' } },
        { type: 'Polygon', arcs: [[5, -3]], properties: { NAME: null } },
        { type: null, properties: { NAME: 'Ghost' } },
      ],
    },
  },
} // prettier-ignore
