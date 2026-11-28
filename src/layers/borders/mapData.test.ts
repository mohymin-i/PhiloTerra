import { describe, expect, it } from 'vitest'
import type { Borders } from '../../data/borders'
import { borderLabels, borderMapData, isModernBorder } from './mapData'
import type { LayerSpecification } from 'maplibre-gl'

const box = (w: number, s: number, e: number, n: number) => [
  [
    [w, s],
    [e, s],
    [e, n],
    [w, n],
    [w, s],
  ],
]

const snapshot: Borders = {
  type: 'FeatureCollection',
  features: [
    // An empire split at the antimeridian, plus an island.
    { type: 'Feature', properties: { NAME: 'Empire' }, geometry: { type: 'MultiPolygon', coordinates: [box(100, 40, 180, 70), box(140, 20, 142, 22)] } },
    { type: 'Feature', properties: { NAME: 'Empire' }, geometry: { type: 'MultiPolygon', coordinates: [box(-180, 60, -170, 70)] } },
    { type: 'Feature', properties: { NAME: 'Small' }, geometry: { type: 'MultiPolygon', coordinates: [box(0, 0, 2, 2)] } },
    { type: 'Feature', properties: { NAME: null }, geometry: { type: 'MultiPolygon', coordinates: [box(10, 10, 20, 20)] } },
  ],
} // prettier-ignore

describe('borders map data', () => {
  const drawn = borderMapData(snapshot)

  it('leaves unnamed areas blank', () => {
    expect(drawn.areas.features).toHaveLength(3)
    expect(drawn.outlines.features).toHaveLength(3)
  })

  it('labels each polity once, in its largest part, bigger polities ranked first', () => {
    const labels = borderLabels(drawn.polities, null).features
    expect(labels.map((f) => f.properties!.name)).toEqual(['Empire', 'Small'])
    const [lon, lat] = labels[0].geometry.coordinates
    expect(lon).toBeGreaterThan(100)
    expect(lat).toBeGreaterThan(40)
    expect(labels[0].properties!.area).toBeGreaterThan(labels[1].properties!.area)
  })

  it('moves a label into view when the usual spot is off screen', () => {
    const [lon, lat] = borderLabels(drawn.polities, [[100, 40, 110, 50]]).features[0].geometry
      .coordinates
    expect(lon).toBeGreaterThanOrEqual(100)
    expect(lon).toBeLessThanOrEqual(110)
    expect(lat).toBeGreaterThanOrEqual(40)
    expect(lat).toBeLessThanOrEqual(50)
  })

  it("hides the base map's modern borders and country names, not cities", () => {
    const layer = (id: string, sourceLayer: string) =>
      ({
        id,
        type: 'line',
        source: 'openmaptiles',
        'source-layer': sourceLayer,
      }) as LayerSpecification
    expect(isModernBorder(layer('boundary_2', 'boundary'))).toBe(true)
    expect(isModernBorder(layer('label_country_1', 'place'))).toBe(true)
    expect(isModernBorder(layer('label_state', 'place'))).toBe(true)
    expect(isModernBorder(layer('label_city', 'place'))).toBe(false)
    expect(isModernBorder(layer('water', 'water'))).toBe(false)
  })

  it('finds a polity across the antimeridian, in the view box on either side', () => {
    // The Empire's part west of 180° (Chukotka-like) is the only one in view.
    const view = [
      [175, 55, 180, 75],
      [-180, 55, -172, 75],
    ] as [number, number, number, number][]
    const [lon] = borderLabels(drawn.polities, view).features[0].geometry.coordinates
    expect(lon < -170 || lon > 175).toBe(true)
  })
})
