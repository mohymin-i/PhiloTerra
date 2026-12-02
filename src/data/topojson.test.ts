import { describe, expect, it } from 'vitest'
import type { Borders } from './borders'
import { twoSquares } from './topojson.fixture'
import { smoothPath, topoFeatures, topoLines, type Topology } from './topojson'

describe('TopoJSON', () => {
  it('decodes quantized, delta-encoded arcs into polygons, following reversed arcs', () => {
    const fc = topoFeatures(twoSquares, 'polities') as Borders
    expect(fc.features.map((f) => f.properties.NAME)).toEqual(['A', 'B', 'AB'])
    expect(fc.features[0].geometry).toEqual({
      type: 'MultiPolygon',
      coordinates: [[[[1, 1], [0, 1], [0, 0], [1, 0], [1, 1]]]],
    }) // prettier-ignore
    expect(fc.features[1].geometry).toEqual({
      type: 'Polygon',
      coordinates: [[[1, 0], [2, 0], [2, 1], [1, 1], [1, 0]]],
    }) // prettier-ignore
  })

  it('reads unquantized files too', () => {
    const plain: Topology<{ NAME: string }> = {
      type: 'Topology',
      arcs: [[[0, 0], [1, 0], [1, 1], [0, 0]]],
      objects: { polities: { type: 'GeometryCollection', geometries: [{ type: 'Polygon', arcs: [[0]], properties: { NAME: 'T' } }] } },
    } // prettier-ignore
    expect(topoFeatures(plain, 'polities').features[0].geometry.coordinates).toEqual([
      [[0, 0], [1, 0], [1, 1], [0, 0]],
    ]) // prettier-ignore
  })

  it('reads only the geometries kept, polygons and lines alike', () => {
    const later = (p: { FROM: number }) => p.FROM >= 10
    expect(topoFeatures(twoSquares, 'polities', { keep: later }).features).toHaveLength(1)
    expect(topoLines(twoSquares, 'lines').geometry.coordinates).toEqual([[[1, 0], [1, 1]]]) // prettier-ignore
    expect(topoLines(twoSquares, 'lines', { keep: later }).geometry.coordinates).toEqual([])
  })

  it('fails loudly on a file without the layer', () => {
    expect(() => topoFeatures(twoSquares, 'countries')).toThrow(/no "countries" layer/)
  })

  it('smooths a path by cutting its corners, keeping its ends', () => {
    const corner = smoothPath([[0, 0], [4, 0], [4, 4]], 1)
    expect(corner).toEqual([[0, 0], [1, 0], [3, 0], [4, 1], [4, 3], [4, 4]])
    // A loop keeps its start, where it meets its neighbours.
    const loop = smoothPath([[0, 0], [4, 0], [4, 4], [0, 0]], 2)
    expect(loop[0]).toEqual([0, 0])
    expect(loop.at(-1)).toEqual([0, 0])
    expect(loop).toHaveLength(16) // its ends, and 2 points on each of round one's 7 segments
    // A straight segment has no corners to cut.
    expect(smoothPath([[0, 0], [1, 1]], 3)).toEqual([[0, 0], [1, 1]])
  }) // prettier-ignore
})
