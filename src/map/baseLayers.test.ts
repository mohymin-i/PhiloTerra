import { describe, expect, it } from 'vitest'
import type { Map as MlMap } from 'maplibre-gl'
import {
  baseLayerIds,
  bottomLayerId,
  areaLayerSlot,
  COAST_RASTER_PREFIX,
  hideBaseLayers,
  rememberBaseLayers,
  waterLayerId,
} from './baseLayers'

const fakeMap = (ids: [string, string][]) =>
  ({ getStyle: () => ({ layers: ids.map(([id, type]) => ({ id, type })) }) }) as unknown as MlMap

describe('base layers', () => {
  it('fails if the base layers were never recorded, rather than hide nothing', () => {
    expect(() => baseLayerIds(fakeMap([]))).toThrow()
  })

  it('records the base style and finds the layer above its background', () => {
    const map = fakeMap([
      ['background', 'background'],
      ['water', 'fill'],
      ['roads', 'line'],
    ])
    rememberBaseLayers(map)
    expect([...baseLayerIds(map)]).toEqual(['background', 'water', 'roads'])
    expect(bottomLayerId(map)).toBe('water')
  })

  it('hides layers until the last overlay that hid them is gone', () => {
    const layers = [
      { id: 'background', type: 'background' },
      { id: 'water', type: 'fill', 'source-layer': 'water' },
      { id: 'boundary_2', type: 'line', 'source-layer': 'boundary' },
      { id: 'poi', type: 'symbol', layout: { visibility: 'none' } },
    ]
    const visibility = new Map<string, string>()
    const map = {
      getStyle: () => ({
        layers: layers.map((l) => ({
          ...l,
          layout: { visibility: visibility.get(l.id) ?? l.layout?.visibility },
        })),
      }),
      getLayer: (id: string) => layers.find((l) => l.id === id),
      setLayoutProperty: (id: string, _: string, v: string) => visibility.set(id, v),
    } as unknown as MlMap
    rememberBaseLayers(map)
    expect(waterLayerId(map)).toBe('water')

    const showA = hideBaseLayers(map, (l) => l.type !== 'background')
    const showB = hideBaseLayers(map, (l) => l.id === 'boundary_2')
    expect(visibility.get('boundary_2')).toBe('none')
    showA()
    expect(visibility.get('water')).toBe('visible')
    expect(visibility.get('boundary_2')).toBe('none') // B still hides it
    showB()
    expect(visibility.get('boundary_2')).toBe('visible')
    // A layer the style itself hides is never shown.
    expect(visibility.has('poi')).toBe(false)
  })

  it('puts areas under the water, or above a raster overlay that covers it', () => {
    const layers = [
      { id: 'background', type: 'background' },
      { id: 'land', type: 'fill' },
      { id: 'water', type: 'fill', 'source-layer': 'water' },
      { id: 'roads', type: 'line' },
      { id: 'labels', type: 'symbol' },
    ]
    const map = {
      getStyle: () => ({ layers }),
      getLayersOrder: () => layers.map((l) => l.id),
      getLayer: (id: string) => layers.find((l) => l.id === id),
    } as unknown as MlMap
    rememberBaseLayers(map)
    const own = ['areas']
    expect(areaLayerSlot(map, own)).toBe('water')
    // The coastlines of the time leave the water to trim the areas.
    layers.splice(3, 0, { id: `${COAST_RASTER_PREFIX}1`, type: 'raster' })
    expect(areaLayerSlot(map, own)).toBe('water')
    // An app raster (ocean depth) below the labels, with the areas already above it.
    layers.splice(5, 0, { id: 'bathymetry', type: 'raster' }, { id: 'areas', type: 'fill' })
    expect(areaLayerSlot(map, own)).toBe('labels')
  })
})
