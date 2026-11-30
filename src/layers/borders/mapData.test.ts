import { describe, expect, it } from 'vitest'
import type { LayerSpecification } from 'maplibre-gl'
import type { BorderSnapshot } from '../../data/borders'
import { borderLabels, borderMapData, isModernBorder, labelText, labelWeight } from './mapData'

const box = (w: number, s: number, e: number, n: number) => [
  [
    [w, s],
    [e, s],
    [e, n],
    [w, n],
    [w, s],
  ],
]

const snapshot: BorderSnapshot = {
  areas: {
    type: 'FeatureCollection',
    features: [
      // An empire on both sides of the antimeridian, plus an island; the build gave it a tint and label.
      { type: 'Feature', properties: { NAME: 'Empire', COLOR: 5, LABEL_X: 120, LABEL_Y: 55, AREA: 1500 }, geometry: { type: 'MultiPolygon', coordinates: [box(100, 40, 180, 70), box(140, 20, 142, 22), box(-180, 60, -170, 70)] } },
      // From an older file: no label point or size, so they are worked out here.
      { type: 'Feature', properties: { NAME: 'Small' }, geometry: { type: 'Polygon', coordinates: box(0, 0, 2, 2) } },
      { type: 'Feature', properties: { NAME: null }, geometry: { type: 'Polygon', coordinates: box(10, 10, 20, 20) } },
    ],
  },
  lines: { type: 'Feature', properties: {}, geometry: { type: 'MultiLineString', coordinates: [[[2, 0], [2, 2]]] } },
} // prettier-ignore

describe('borders map data', () => {
  const drawn = borderMapData(snapshot)

  it('tints polities with the tint the build chose, leaving unclaimed land blank', () => {
    expect(drawn.areas.features).toHaveLength(2)
    expect(drawn.areas.features[0].properties!.tint).toBe('#3e9aa8')
    // Borders come as built: each once, no coasts.
    expect(drawn.outlines.features).toEqual([snapshot.lines])
  })

  it('labels each polity once, at its centre, bigger ones weightier', () => {
    const labels = borderLabels(drawn.polities, null).features
    expect(labels.map((f) => f.properties!.name)).toEqual(['Empire', 'Small'])
    expect(labels[0].geometry.coordinates).toEqual([120, 55])
    const [lon, lat] = labels[1].geometry.coordinates
    expect(lon).toBeCloseTo(1, 1)
    expect(lat).toBeCloseTo(1, 1)
    expect(labels[0].properties!.weight).toBeGreaterThan(labels[1].properties!.weight)
  })

  it('moves a label into view when the usual spot is off screen', () => {
    const [lon, lat] = borderLabels(drawn.polities, [[100, 40, 110, 50]]).features[0].geometry
      .coordinates
    expect(lon).toBeGreaterThanOrEqual(100)
    expect(lon).toBeLessThanOrEqual(110)
    expect(lat).toBeGreaterThanOrEqual(40)
    expect(lat).toBeLessThanOrEqual(50)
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

  it('leaves out script the font has no glyphs for, keeping the rest of the name tidy', () => {
    expect(labelText('Niitsítpiis-stahkoii ᖹᐟᒧᐧᐨᑯᐧ ᓴᐦᖾᐟ (Blackfoot / Niitsítapi ᖹᐟᒧᐧᒣᑯ)')).toBe(
      'Niitsítpiis-stahkoii (Blackfoot / Niitsítapi)',
    )
    expect(labelText('ᐊᓂᔑᓈᐯᐗᑭ (Anishinabewaki)')).toBe('Anishinabewaki')
    expect(labelText('Wazhazhe 𐓏𐒰𐓓𐒰𐓓𐒷 (Osage)')).toBe('Wazhazhe (Osage)')
    expect(labelText('Kingdom of Kongo')).toBe('Kingdom of Kongo')
    // A name with nothing drawable gets no label at all, not an empty one.
    const only = borderMapData({
      areas: { type: 'FeatureCollection', features: [{ type: 'Feature', properties: { NAME: 'ᐊᓂᔑᓈᐯᐗᑭ' }, geometry: { type: 'Polygon', coordinates: box(0, 0, 1, 1) } }] },
      lines: snapshot.lines,
    }) // prettier-ignore
    expect(borderLabels(only.polities, null).features).toEqual([])
  })

  it('sizes names on a log scale of the polity', () => {
    expect(labelWeight(0.1)).toBe(0)
    expect(labelWeight(45)).toBeCloseTo(0.7, 1)
    expect(labelWeight(500)).toBe(1)
    expect(labelWeight(5000)).toBe(1)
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
})
