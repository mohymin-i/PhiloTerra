import { describe, expect, it } from 'vitest'
import type { Position } from 'geojson'
import { colorIndex } from '../../src/data/borderSnapshots.ts'
import { annotate, cutAtNecks, dropSlivers, isSliver, type Polities } from './mosaic.ts'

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
  })
})
