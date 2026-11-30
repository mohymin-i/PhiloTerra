import { describe, expect, it } from 'vitest'
import { threeSquares } from './topojson.fixture'
import { topoFeatures, topoSharedEdges, type Topology } from './topojson'

describe('TopoJSON', () => {
  it('decodes quantized, delta-encoded arcs into polygons, following reversed arcs', () => {
    const fc = topoFeatures(threeSquares, 'polities')
    expect(fc.features.map((f) => f.properties.NAME)).toEqual(['A', 'B', null])
    expect(fc.features[0].geometry).toEqual({
      type: 'MultiPolygon',
      coordinates: [[[[1, 1], [0, 1], [0, 0], [1, 0], [1, 1]]]],
    }) // prettier-ignore
    expect(fc.features[1].geometry).toEqual({
      type: 'Polygon',
      coordinates: [[[1, 0], [2, 0], [2, 1], [1, 1], [1, 0]]],
    }) // prettier-ignore
    expect(fc.features[1].properties.SUBJECTO).toBe('A')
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

  it('gives each shared edge once, where the filter keeps it, and no outer edges', () => {
    const differ = topoSharedEdges(threeSquares, 'polities', (a, b) => a.NAME !== b.NAME)
    expect(differ.geometry.coordinates).toEqual([
      [[1, 0], [1, 1]],
      [[2, 0], [2, 1]],
    ]) // prettier-ignore
    const bothNamed = topoSharedEdges(threeSquares, 'polities', (a, b) => !!a.NAME && !!b.NAME)
    expect(bothNamed.geometry.coordinates).toEqual([
      [
        [1, 0],
        [1, 1],
      ],
    ])
  })

  it('fails loudly on a file without the layer', () => {
    expect(() => topoFeatures(threeSquares, 'countries')).toThrow(/no "countries" layer/)
  })
})
