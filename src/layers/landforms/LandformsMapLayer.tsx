import { useEffect, useMemo } from 'react'
import type { ExpressionSpecification, Map as MlMap } from 'maplibre-gl'
import { MapLayerStatus } from '../../components/ui'
import { loadLandforms, type LandformKind, type Landforms } from '../../data/earth'
import { convertHeight, formatHeight, type Units } from '../../lib/units'
import { useQuery } from '../../lib/useQuery'
import { baseLayerIds } from '../../map/baseLayers'
import { EMPTY, INTERACTIVE_PREFIX, useGeoJsonLayer } from '../../map/useGeoJsonLayer'
import { usePopupOnClick } from '../../map/usePopupOnClick'
import { useAppStore } from '../../state/store'
import type { MapLayerProps } from '../types'

const DEM = 'landforms-dem'
const RELIEF = 'landforms-relief'
/** Long areas named along their length, the rest at a point (placement can't vary by feature). */
const AREA_LINES = `${INTERACTIVE_PREFIX}landform-area-lines`
const AREA_POINTS = `${INTERACTIVE_PREFIX}landform-area-points`
const MAJOR_LINES = `${INTERACTIVE_PREFIX}landform-major-lines`
const MAJOR_POINTS = `${INTERACTIVE_PREFIX}landform-major-points`
const MAJOR_MIDDLES = `${INTERACTIVE_PREFIX}landform-major-middles`
/** Landforms Natural Earth names from this zoom or before are the great ones. */
const MAJOR = 3
/** Names follow their curves from this zoom; before it the globe is too small for them to fit. */
const CURVES_FROM = 3
const PEAKS = `${INTERACTIVE_PREFIX}landform-peaks`
/** The base map's own peaks (OpenStreetMap's), named once zoomed in past Natural Earth's. */
const OSM_PEAKS = `${INTERACTIVE_PREFIX}landform-osm-peaks`
/** Natural Earth's peaks give way to OpenStreetMap's, which are many more, from this zoom. */
const OSM_FROM = 9

/**
 * Each kind's lettering, on the base map's pale land: earth browns for
 * mountains and uplands, sand for deserts, green for lowlands, teal for
 * wetlands, slate for peninsulas; all at least 5:1 against the land and
 * sand, and 3.5:1 on deep shading, with a pale halo besides.
 */
const COLORS: Record<LandformKind, string> = {
  mountains: '#6e4a2e',
  upland: '#6b5a2c',
  desert: '#8a5a12',
  lowland: '#3f6131',
  valley: '#5e4b3a',
  wetland: '#22625d',
  peninsula: '#4c5163',
  peak: '#4a3a2c',
  depression: '#3f6131',
  pass: '#4a3a2c',
}
const color: ExpressionSpecification = [
  'match',
  ['get', 'kind'],
  ...Object.entries(COLORS).flat(),
  '#4a3a2c',
] as unknown as ExpressionSpecification

/**
 * A height label for features whose `property` is in metres, in the chosen
 * unit as formatHeight writes it ("8,849 m"), keeping the sign: a
 * depression's floor is below sea level.
 */
function heightLabel(property: string, units: Units): ExpressionSpecification {
  const metres: ExpressionSpecification = ['get', property]
  return [
    'concat',
    [
      'number-format',
      ['round', ['*', metres, convertHeight(1, units.height)]],
      {
        locale: navigator.language,
      },
    ],
    ` ${units.height}`,
  ]
}

/** A name with its height in smaller type beneath. */
function nameAndHeight(name: ExpressionSpecification, height: ExpressionSpecification) {
  return ['format', name, {}, '\n', {}, height, { 'font-scale': 0.85 }] as ExpressionSpecification
}

/** The names of areas of one geometry: italic capitals, bigger for the great ranges and deserts. */
function areaLabels(id: string, geometry: 'LineString' | 'Point', rank: 'major' | 'minor') {
  return {
    id,
    type: 'symbol' as const,
    filter: [
      'all',
      ['==', ['geometry-type'], geometry],
      [rank === 'major' ? '<=' : '>', ['get', 'minzoom'], MAJOR],
      ['>=', ['zoom'], ['-', ['get', 'minzoom'], 1]],
      ['!', ['in', ['get', 'kind'], ['literal', ['peak', 'depression', 'pass']]]],
    ] as ExpressionSpecification,
    layout: {
      // Anywhere along a range (once per 600 px), so a town's name in its middle doesn't hide it.
      'symbol-placement': geometry === 'LineString' ? ('line' as const) : ('point' as const),
      'symbol-spacing': 600,
      'symbol-sort-key': ['get', 'minzoom'] as ExpressionSpecification,
      'text-field': ['get', 'name'] as ExpressionSpecification,
      'text-font': ['Noto Sans Italic'],
      'text-transform': 'uppercase' as const,
      'text-letter-spacing': 0.2,
      'text-max-angle': 25,
      'text-max-width': 7,
      // Natural Earth names the great ones first (low minzoom).
      'text-size': [
        'interpolate',
        ['linear'],
        ['zoom'],
        2,
        ['interpolate', ['linear'], ['get', 'minzoom'], 2, 12, 6, 9],
        8,
        ['interpolate', ['linear'], ['get', 'minzoom'], 2, 17, 6, 12],
      ] as ExpressionSpecification,
    },
    paint: {
      'text-color': color,
      'text-halo-color': 'rgba(255, 255, 255, 0.75)',
      'text-halo-width': 1.25,
    },
  }
}

/** A point at the middle of each curve, to name it at before the curve fits. */
function middlesOf(landforms: Landforms | undefined): Landforms {
  if (!landforms) return EMPTY as Landforms
  const features: Landforms['features'] = []
  for (const f of landforms.features) {
    if (f.geometry.type !== 'LineString') continue
    const line = f.geometry.coordinates
    features.push({ ...f, geometry: { type: 'Point', coordinates: line[line.length >> 1] } })
  }
  return { type: 'FeatureCollection', features }
}

/** The first of the base map's layers that passes `test`, to slot ours in beneath. */
function firstBaseLayer(map: MlMap, test: (id: string, type: string, source?: string) => boolean) {
  const base = baseLayerIds(map)
  return map
    .getStyle()
    .layers.find(
      (l) =>
        base.has(l.id) && test(l.id, l.type, 'source-layer' in l ? l['source-layer'] : undefined),
    )?.id
}

/**
 * Shaded relief at every zoom (the base map's own fades out past zoom 6),
 * from elevation tiles (SRTM, GMTED2010, ETOPO1 and others, on AWS Open
 * Data), and the names of the world's mountain ranges, deserts, plateaus,
 * plains, valleys, deltas and peninsulas (Natural Earth), long ones written
 * along their length, with its notable peaks and their heights; clicking a
 * name says what it is, with its Wikipedia article.
 */
export function LandformsMapLayer({ map }: MapLayerProps) {
  const units = useAppStore((s) => s.units)
  const query = useQuery('landforms', loadLandforms)

  // Relief beneath the rivers and the sea (which hides the sea floor's), above the land cover.
  useEffect(() => {
    map.addSource(DEM, {
      type: 'raster-dem',
      tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],
      encoding: 'terrarium',
      tileSize: 256,
      maxzoom: 14,
      attribution:
        'Terrain: <a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md">Mapzen, SRTM, GMTED2010, ETOPO1 and others</a>',
    })
    map.addLayer(
      {
        id: RELIEF,
        type: 'hillshade',
        source: DEM,
        paint: {
          'hillshade-method': 'igor',
          // Gentle on the whole globe, where the base map's own relief still shows, then stronger.
          'hillshade-exaggeration': [
            'interpolate',
            ['linear'],
            ['zoom'],
            1,
            0.25,
            6,
            0.45,
            12,
            0.6,
          ],
          'hillshade-shadow-color': 'rgba(52, 40, 24, 0.9)',
          'hillshade-highlight-color': 'rgba(255, 252, 240, 0.6)',
          'hillshade-accent-color': 'rgba(52, 40, 24, 0.4)',
        },
      },
      firstBaseLayer(map, (_, type, source) => source === 'waterway' && type === 'line'),
    )
    return () => {
      if (map.getLayer(RELIEF)) map.removeLayer(RELIEF)
      if (map.getSource(DEM)) map.removeSource(DEM)
    }
  }, [map])

  // Names go under the base map's labels, so towns and countries win where they collide.
  const firstLabel = useMemo(() => firstBaseLayer(map, (_, type) => type === 'symbol'), [map])
  useGeoJsonLayer(
    map,
    'landforms',
    query.data ?? EMPTY,
    [
      {
        id: PEAKS,
        type: 'symbol',
        maxzoom: OSM_FROM,
        filter: [
          'all',
          ['>=', ['zoom'], ['-', ['get', 'minzoom'], 1]],
          ['in', ['get', 'kind'], ['literal', ['peak', 'depression', 'pass']]],
        ],
        layout: {
          'symbol-sort-key': ['get', 'minzoom'],
          'icon-image': ['match', ['get', 'kind'], 'peak', 'triangle_11', 'circle_11'],
          'icon-size': 0.75,
          'text-field': nameAndHeight(['get', 'name'], heightLabel('elevation', units)),
          'text-font': ['Noto Sans Regular'],
          'text-size': 11,
          'text-anchor': 'top',
          'text-offset': [0, 0.6],
          'text-optional': true,
        },
        paint: {
          'text-color': color,
          'icon-opacity': 0.8,
          'text-halo-color': 'rgba(255, 255, 255, 0.8)',
          'text-halo-width': 1.25,
        },
      },
      // Above the peaks, so a range's name wins over the peaks along it.
      areaLabels(AREA_POINTS, 'Point', 'minor'),
      areaLabels(AREA_LINES, 'LineString', 'minor'),
      // The great ones (the Andes, the Sahara) above even the base map's
      // labels, so the whole globe shows them; on top of everything else.
      { ...areaLabels(MAJOR_POINTS, 'Point', 'major'), placeBefore: undefined },
      {
        ...areaLabels(MAJOR_LINES, 'LineString', 'major'),
        minzoom: CURVES_FROM,
        placeBefore: undefined,
      },
    ],
    firstLabel,
  )

  // Seen whole, the globe is too small for names along curves: the great
  // ranges are named straight across their middles until then.
  const middles = useMemo(() => middlesOf(query.data), [query.data])
  useGeoJsonLayer(map, 'landform-middles', middles, [
    {
      ...areaLabels(MAJOR_MIDDLES, 'Point', 'major'),
      maxzoom: CURVES_FROM,
      placeBefore: undefined,
    },
  ])

  // Past Natural Earth's peaks, OpenStreetMap's from the base map's own tiles.
  useEffect(() => {
    map.addLayer(
      {
        id: OSM_PEAKS,
        type: 'symbol',
        source: 'openmaptiles',
        'source-layer': 'mountain_peak',
        minzoom: OSM_FROM,
        filter: [
          'all',
          ['in', ['get', 'class'], ['literal', ['peak', 'volcano']]],
          ['has', 'name'],
          ['has', 'ele'],
          // The highest few in each tile, then all of them close up.
          ['<=', ['get', 'rank'], ['step', ['zoom'], 3, 11, 6, 13, 99]],
        ],
        layout: {
          'symbol-sort-key': ['-', ['get', 'ele']],
          'icon-image': ['match', ['get', 'class'], 'volcano', 'volcano_11', 'triangle_11'],
          'icon-size': 0.75,
          'text-field': nameAndHeight(
            ['coalesce', ['get', 'name:en'], ['get', 'name']],
            heightLabel('ele', units),
          ),
          'text-font': ['Noto Sans Regular'],
          'text-size': 11,
          'text-anchor': 'top',
          'text-offset': [0, 0.6],
          'text-optional': true,
        },
        paint: {
          'text-color': COLORS.peak,
          'icon-opacity': 0.8,
          'text-halo-color': 'rgba(255, 255, 255, 0.8)',
          'text-halo-width': 1.25,
        },
      },
      firstLabel,
    )
    return () => {
      if (map.getLayer(OSM_PEAKS)) map.removeLayer(OSM_PEAKS)
    }
  }, [map, firstLabel, units])

  // Heights follow the chosen unit.
  useEffect(() => {
    if (map.getLayer(PEAKS)) {
      map.setLayoutProperty(
        PEAKS,
        'text-field',
        nameAndHeight(['get', 'name'], heightLabel('elevation', units)),
      )
    }
  }, [map, units])

  const areaPopup = (p: Record<string, unknown>) => ({
    title: String(p.name),
    detail: String(p.what),
    url: p.wiki ? wikiUrl(String(p.wiki)) : undefined,
  })
  usePopupOnClick(map, AREA_LINES, areaPopup)
  usePopupOnClick(map, AREA_POINTS, areaPopup)
  usePopupOnClick(map, MAJOR_LINES, areaPopup)
  usePopupOnClick(map, MAJOR_POINTS, areaPopup)
  usePopupOnClick(map, MAJOR_MIDDLES, areaPopup)
  usePopupOnClick(map, PEAKS, (p) => ({
    title: String(p.name),
    detail: `${p.what} · ${heightWords(Number(p.elevation), units)}`,
    url: p.wiki ? wikiUrl(String(p.wiki)) : undefined,
  }))
  usePopupOnClick(map, OSM_PEAKS, (p) => ({
    title: String(p['name:en'] ?? p.name),
    detail: `${p.class === 'volcano' ? 'Volcano' : 'Mountain'} · ${heightWords(Number(p.ele), units)}`,
  }))

  return <MapLayerStatus query={query} what="landforms" />
}

/** "8,849 m above sea level", "154 m below sea level". */
function heightWords(m: number, units: Units): string {
  return `${formatHeight(m, units)} ${m < 0 ? 'below' : 'above'} sea level`
}

const wikiUrl = (title: string) =>
  `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`
