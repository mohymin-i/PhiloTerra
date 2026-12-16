/**
 * Map overlays for a world: the ocean currents (streamlines, warm and
 * cold), the rivers (wider the more they carry), plate
 * boundaries (coloured by type, transforms dashed too, all on a dark casing
 * so they show on sea and land alike), arrows for plate motion, the
 * hotspots, and names: of continents, islands, oceans, seas and ranges, or
 * of the plates on the Plates map.
 */
import type { ExpressionSpecification, GeoJSONSource, Map as MlMap } from 'maplibre-gl'
import type { CurrentLines, Rivers, WorldVectors } from '../vectors'

export type Overlay = 'currents' | 'rivers' | 'boundaries' | 'motion' | 'hotspots' | 'names'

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
/**
 * Currents: warm (heading polewards) and cold (towards the equator), and
 * water running east or west in pale grey; checked with the dataviz
 * validator against each other and the boundary colours they share the sea
 * with (apart from the rivers' blue on land).
 */
export const CURRENT_COLORS = { warm: '#FFC680', cold: '#5EEAD4', neutral: '#C9D1DC' } as const
/**
 * Names as atlases set them, light on a dark halo so they read on every
 * map: land upright in white, water in pale blue italics, ranges in pale
 * tan capitals.
 */
const LAND_TEXT = '#f5f7fa'
const WATER_TEXT = '#b9dcf7'
const RANGE_TEXT = '#efdcb4'
const LABEL_HALO = 'rgba(8, 10, 16, 0.8)'
const FONTS = {
  regular: ['Noto Sans Regular'],
  bold: ['Noto Sans Bold'],
  italic: ['Noto Sans Italic'],
}

const LAYERS: Record<Overlay, string[]> = {
  currents: ['world-current-casing', 'world-currents'],
  rivers: ['world-river-casing', 'world-rivers'],
  boundaries: ['world-boundary-casing', 'world-boundary-solid', 'world-boundary-transform'],
  motion: ['world-motion-casing', 'world-motion'],
  hotspots: ['world-hotspots'],
  names: ['world-labels', 'world-plate-labels'],
}

/** The first overlay layer: the world's tiles go underneath it. */
export const FIRST_OVERLAY = LAYERS.currents[0]

const empty = { type: 'FeatureCollection' as const, features: [] }

export function addOverlays(map: MlMap): void {
  map.addSource('world-currents', { type: 'geojson', data: empty })
  map.addSource('world-rivers', { type: 'geojson', data: empty })
  map.addSource('world-boundaries', { type: 'geojson', data: empty })
  map.addSource('world-motion', { type: 'geojson', data: empty })
  map.addSource('world-hotspots', { type: 'geojson', data: empty })
  map.addSource('world-labels', { type: 'geojson', data: empty })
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
    id: 'world-current-casing',
    type: 'line',
    source: 'world-currents',
    layout: { 'line-join': 'round', 'line-cap': 'round' },
    paint: { 'line-color': RIVER_CASING, 'line-width': 3 },
  })
  map.addLayer({
    id: 'world-currents',
    type: 'line',
    source: 'world-currents',
    layout: { 'line-join': 'round', 'line-cap': 'round' },
    paint: {
      'line-color': [
        'match',
        ['get', 'kind'],
        'warm',
        CURRENT_COLORS.warm,
        'cold',
        CURRENT_COLORS.cold,
        CURRENT_COLORS.neutral,
      ],
      'line-width': 1.25,
    },
  })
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
  // Bigger places first where labels would overlap; bigger and more
  // spaced out the bigger the place, and growing as you zoom in.
  const kind: ExpressionSpecification = ['get', 'kind']
  const size = (base: ExpressionSpecification): ExpressionSpecification => [
    'interpolate',
    ['linear'],
    ['zoom'],
    1,
    base,
    6,
    ['*', 1.6, base],
  ]
  map.addLayer({
    id: 'world-labels',
    type: 'symbol',
    source: 'world-labels',
    filter: ['!=', kind, 'plate'],
    layout: {
      'symbol-sort-key': ['-', 0, ['get', 'share']],
      'text-field': ['get', 'name'],
      'text-font': [
        'match',
        kind,
        ['ocean', 'sea'],
        ['literal', FONTS.italic],
        'continent',
        ['literal', FONTS.bold],
        ['literal', FONTS.regular],
      ],
      'text-size': size(['match', kind, 'continent', 15, 'ocean', 14, 'range', 10, 11.5]),
      'text-transform': ['match', kind, ['continent', 'ocean', 'range'], 'uppercase', 'none'],
      'text-letter-spacing': ['match', kind, ['continent', 'ocean'], 0.25, 'range', 0.15, 0.05],
      'text-max-width': 8,
    },
    paint: {
      'text-color': ['match', kind, ['ocean', 'sea'], WATER_TEXT, 'range', RANGE_TEXT, LAND_TEXT],
      'text-halo-color': LABEL_HALO,
      'text-halo-width': 1.5,
    },
  })
  map.addLayer({
    id: 'world-plate-labels',
    type: 'symbol',
    source: 'world-labels',
    filter: ['==', kind, 'plate'],
    layout: {
      'symbol-sort-key': ['-', 0, ['get', 'share']],
      'text-field': ['get', 'name'],
      'text-font': FONTS.bold,
      'text-size': size(['literal', 13]),
      'text-transform': 'uppercase',
      'text-letter-spacing': 0.15,
      'text-max-width': 8,
    },
    paint: {
      'text-color': LAND_TEXT,
      'text-halo-color': LABEL_HALO,
      'text-halo-width': 1.5,
    },
  })
}

export function setOverlayData(map: MlMap, vectors: WorldVectors): void {
  map.getSource<GeoJSONSource>('world-boundaries')?.setData(vectors.boundaries)
  map.getSource<GeoJSONSource>('world-motion')?.setData(vectors.motion)
  map.getSource<GeoJSONSource>('world-hotspots')?.setData(vectors.hotspots)
  map.getSource<GeoJSONSource>('world-labels')?.setData(vectors.labels)
}

export function setCurrentData(map: MlMap, currents: CurrentLines): void {
  map.getSource<GeoJSONSource>('world-currents')?.setData(currents)
}

export function setRiverData(map: MlMap, rivers: Rivers): void {
  map.getSource<GeoJSONSource>('world-rivers')?.setData(rivers)
}

/** Shows the overlays picked; on the Plates map, names are the plates'. */
export function showOverlays(map: MlMap, shown: Record<Overlay, boolean>, plates: boolean): void {
  for (const overlay of Object.keys(LAYERS) as Overlay[]) {
    for (const id of LAYERS[overlay]) {
      if (!map.getLayer(id)) continue
      let visible = shown[overlay]
      if (id === 'world-labels') visible &&= !plates
      if (id === 'world-plate-labels') visible &&= plates
      map.setLayoutProperty(id, 'visibility', visible ? 'visible' : 'none')
    }
  }
}
