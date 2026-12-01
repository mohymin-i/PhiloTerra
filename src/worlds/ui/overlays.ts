/**
 * Map overlays for a world: the rivers (wider the more they carry), plate
 * boundaries (coloured by type, transforms dashed too, all on a dark casing
 * so they show on sea and land alike), arrows for plate motion, and the
 * hotspots.
 */
import type { ExpressionSpecification, GeoJSONSource, Map as MlMap } from 'maplibre-gl'
import type { Rivers, WorldVectors } from '../vectors'

export type Overlay = 'rivers' | 'boundaries' | 'motion' | 'hotspots'

/**
 * Boundary and river colours, checked with the dataviz validator for
 * colour-blind separation (map colours, like the base style's, not theme
 * tokens).
 */
export const BOUNDARY_COLORS = {
  convergent: '#E0533D',
  divergent: '#3987e5',
  transform: '#B59A00',
} as const
const CASING = 'rgba(8, 10, 16, 0.85)'
const ARROW = '#f5f7fa'
export const RIVER_COLOR = '#4fc3f7'
const RIVER_CASING = 'rgba(8, 10, 16, 0.5)'

const LAYERS: Record<Overlay, string[]> = {
  rivers: ['world-river-casing', 'world-rivers'],
  boundaries: ['world-boundary-casing', 'world-boundary-solid', 'world-boundary-transform'],
  motion: ['world-motion-casing', 'world-motion'],
  hotspots: ['world-hotspots'],
}

/** The first overlay layer: the world's tiles go underneath it. */
export const FIRST_OVERLAY = LAYERS.rivers[0]

const empty = { type: 'FeatureCollection' as const, features: [] }

export function addOverlays(map: MlMap): void {
  map.addSource('world-rivers', { type: 'geojson', data: empty })
  map.addSource('world-boundaries', { type: 'geojson', data: empty })
  map.addSource('world-motion', { type: 'geojson', data: empty })
  map.addSource('world-hotspots', { type: 'geojson', data: empty })
  // Wider for bigger rivers (from 1,000 m³/s up to the Amazon's ~200,000),
  // and wider again close up.
  const width = (scale: number, extra = 0): ExpressionSpecification => [
    'interpolate',
    ['linear'],
    ['log10', ['get', 'flow']],
    3,
    0.6 * scale + extra,
    4,
    1.4 * scale + extra,
    5.3,
    3 * scale + extra,
  ]
  map.addLayer({
    id: 'world-river-casing',
    type: 'line',
    source: 'world-rivers',
    layout: { 'line-join': 'round', 'line-cap': 'round' },
    paint: {
      'line-color': RIVER_CASING,
      'line-width': ['interpolate', ['linear'], ['zoom'], 2, width(1, 1.5), 7, width(3, 2)],
    },
  })
  map.addLayer({
    id: 'world-rivers',
    type: 'line',
    source: 'world-rivers',
    layout: { 'line-join': 'round', 'line-cap': 'round' },
    paint: {
      'line-color': RIVER_COLOR,
      'line-width': ['interpolate', ['linear'], ['zoom'], 2, width(1), 7, width(3)],
    },
  })
  map.addLayer({
    id: 'world-boundary-casing',
    type: 'line',
    source: 'world-boundaries',
    layout: { 'line-join': 'round', 'line-cap': 'round' },
    paint: { 'line-color': CASING, 'line-width': 4.5 },
  })
  map.addLayer({
    id: 'world-boundary-solid',
    type: 'line',
    source: 'world-boundaries',
    filter: ['!=', ['get', 'kind'], 'transform'],
    layout: { 'line-join': 'round', 'line-cap': 'round' },
    paint: {
      'line-color': [
        'match',
        ['get', 'kind'],
        'convergent',
        BOUNDARY_COLORS.convergent,
        BOUNDARY_COLORS.divergent,
      ],
      'line-width': 2.5,
    },
  })
  map.addLayer({
    id: 'world-boundary-transform',
    type: 'line',
    source: 'world-boundaries',
    filter: ['==', ['get', 'kind'], 'transform'],
    paint: {
      'line-color': BOUNDARY_COLORS.transform,
      'line-width': 2.5,
      'line-dasharray': [2, 1.5],
    },
  })
  map.addLayer({
    id: 'world-motion-casing',
    type: 'line',
    source: 'world-motion',
    layout: { 'line-join': 'round', 'line-cap': 'round' },
    paint: { 'line-color': CASING, 'line-width': 3.5 },
  })
  map.addLayer({
    id: 'world-motion',
    type: 'line',
    source: 'world-motion',
    layout: { 'line-join': 'round', 'line-cap': 'round' },
    paint: { 'line-color': ARROW, 'line-width': 1.5 },
  })
  map.addLayer({
    id: 'world-hotspots',
    type: 'circle',
    source: 'world-hotspots',
    paint: {
      'circle-radius': 5,
      'circle-color': ARROW,
      'circle-stroke-color': CASING,
      'circle-stroke-width': 2,
    },
  })
}

export function setOverlayData(map: MlMap, vectors: WorldVectors): void {
  map.getSource<GeoJSONSource>('world-boundaries')?.setData(vectors.boundaries)
  map.getSource<GeoJSONSource>('world-motion')?.setData(vectors.motion)
  map.getSource<GeoJSONSource>('world-hotspots')?.setData(vectors.hotspots)
}

export function setRiverData(map: MlMap, rivers: Rivers): void {
  map.getSource<GeoJSONSource>('world-rivers')?.setData(rivers)
}

export function showOverlays(map: MlMap, shown: Record<Overlay, boolean>): void {
  for (const overlay of Object.keys(LAYERS) as Overlay[]) {
    for (const id of LAYERS[overlay]) {
      if (map.getLayer(id)) {
        map.setLayoutProperty(id, 'visibility', shown[overlay] ? 'visible' : 'none')
      }
    }
  }
}
