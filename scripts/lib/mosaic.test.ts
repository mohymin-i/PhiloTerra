import { describe, expect, it } from 'vitest'
import type { Position } from 'geojson'
import { colorIndex } from '../../src/data/bordersShared.ts'
import { annotate, cutAtNecks, dropSlivers, isSliver, ringWidth, type Polities } from './mosaic.ts'

const square = (x: number, y: number, size: number): Position[] => [
  [x, y],
  [x + size, y],
  [x + size, y + size],
  [x, y + size],
  [x, y],
]

// Two 1° blobs joined by a corridor 0.0045° (~0.5 km) wide and 2° long: a data error.
const dumbbell: Position[] = [
  [0, 0], [1, 0], [1, 0.5], [3, 0.5], [3, 0], [4, 0], [4, 1], [3, 1],
  [3, 0.5045], [1, 0.5045], [1, 1], [0, 1], [0, 0],
] // prettier-ignore

describe('border mosaic clean-up', () => {
  it('tells slivers from land, including small round islands', () => {
    expect(
      isSliver([
        [1, 0.5],
        [3, 0.5],
        [3, 0.5045],
        [1, 0.5045],
        [1, 0.5],
      ]),
    ).toBe(true)
    expect(isSliver(square(0, 0, 1))).toBe(false)
    expect(isSliver(square(10, 10, 0.01))).toBe(false) // a ~1 km island
  })

  it('cuts a thin corridor off at its necks', () => {
    const pieces = cutAtNecks(dumbbell)
    expect(pieces).toHaveLength(3)
    expect(pieces.filter(isSliver)).toHaveLength(1)
  })

  it('cuts at wider necks when asked, and measures a strip by its breadth', () => {
    // A 1° square with a strip 0.05° (~5.6 km) wide and 3° long along its edge: a coastal fringe.
    const fringe: Position[] = [
      [0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [4, 0.05], [3, 0.05], [2, 0.05], [1, 0.05], [1, 1], [0, 1], [0, 0],
    ] // prettier-ignore
    expect(cutAtNecks(fringe)).toHaveLength(1)
    // Cut at 10 km necks: the square, and the strip in one or more pieces, each ~5 km wide.
    const widths = cutAtNecks(fringe, 10)
      .map(ringWidth)
      .sort((x, y) => y - x)
    expect(widths.length).toBeGreaterThan(1)
    expect(widths[0]).toBeGreaterThan(20)
    for (const w of widths.slice(1)) {
      expect(w).toBeGreaterThan(4)
      expect(w).toBeLessThan(6)
    }
  })

  it("doesn't cut across a narrow inlet", () => {
    const inlet: Position[] = [
      [0, 0], [5, 0], [5, 5], [5.0045, 5], [5.0045, 0], [10, 0], [10, 10], [0, 10], [0, 0],
    ] // prettier-ignore
    expect(cutAtNecks(inlet)).toHaveLength(1)
  })

  it('drops slivers, and polities that were nothing else', () => {
    const polities: Polities = {
      type: 'FeatureCollection',
      features: [
        { type: 'Feature', properties: { NAME: 'Dumbbell' }, geometry: { type: 'Polygon', coordinates: [dumbbell] } },
        { type: 'Feature', properties: { NAME: 'Sliver' }, geometry: { type: 'Polygon', coordinates: [[[10, 0], [12, 0], [12, 0.004], [10, 0.004], [10, 0]]] } },
      ],
    } // prettier-ignore
    const result = dropSlivers(polities)
    expect(result.dropped).toBe(2)
    expect(result.lost).toEqual(['Sliver'])
    expect(result.polities.features).toHaveLength(1)
    expect(result.polities.features[0].geometry.coordinates).toHaveLength(2)
  })

  it('gives neighbours different tints, and each polity a label inside it', () => {
    // Two names whose usual tints clash.
    const names = Array.from({ length: 50 }, (_, i) => `Polity ${i}`)
    const a = names[0]
    const b = names.find((n, i) => i > 0 && colorIndex(n) === colorIndex(a))!
    const polities: Polities = {
      type: 'FeatureCollection',
      features: [
        { type: 'Feature', properties: { NAME: a }, geometry: { type: 'Polygon', coordinates: [square(0, 0, 2)] } },
        { type: 'Feature', properties: { NAME: b }, geometry: { type: 'Polygon', coordinates: [square(2, 0, 1)] } },
      ],
    } // prettier-ignore
    annotate(polities)
    const [pa, pb] = polities.features.map((f) => f.properties)
    // The bigger one keeps its usual tint.
    expect(pa.COLOR).toBe(colorIndex(a))
    expect(pb.COLOR).not.toBe(pa.COLOR)
    expect(pa.LABEL_X).toBeCloseTo(1, 1)
    expect(pb.LABEL_X).toBeCloseTo(2.5, 1)
    expect(pa.AREA).toBeGreaterThan(pb.AREA!)
    // Next period, the smaller one keeps its tint where it can, even over its usual one.
    annotate(polities, new Map([[b, pb.COLOR!]]))
    expect(polities.features[1].properties.COLOR).toBe(pb.COLOR)
  })
})
