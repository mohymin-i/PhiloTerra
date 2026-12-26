/** How the deep-time surface is drawn, from the tiles of tiles.ts. */
import type { ExpressionSpecification, Map as MlMap } from 'maplibre-gl'
import { bottomLayerId } from '../../map/baseLayers'
import { SwapLayers } from '../../map/swapLayers'
import { MAX_TILE_ZOOM, TILE_SIZE } from './tiles'

export const PROTOCOL = 'ptdeep'
export const TILE_URL = /^ptdeep:\/\/([\d.]+)\/(\d+)\/(\d+)\/(\d+)$/

/** The deep sea, also the colour of the poles beyond the tiles' reach. */
export const DEEP_SEA = '#0d2a4f'

/**
 * Colours by height as on Scotese's PALEOMAP paleogeographic maps (Scotese
 * & Wright 2018): deep ocean dark blue, ridges a lighter blue, shelves and
 * flooded continents light blue, coasts dark green, lowlands green,
 * plateaus and foothills tan, mountains brown, the highest peaks white.
 */
const RELIEF: ExpressionSpecification = [
  'interpolate',
  ['linear'],
  ['elevation'],
  -6000,
  '#0a2141',
  -4500,
  DEEP_SEA,
  -3000,
  '#1d4f86',
  -1500,
  '#3b78b4',
  -200,
  '#7fb9e0',
  -1,
  '#b5dcf0',
  0,
  '#3c7a3f',
  150,
  '#5c9a4c',
  500,
  '#9aa760',
  1000,
  '#c8ae74',
  2000,
  '#a77b4e',
  3500,
  '#7d5c42',
  5000,
  '#f2f2f2',
]

/** The deep-time surface on the map: colours by height, and relief shading. */
export function surfaceLayers(map: MlMap): SwapLayers {
  return new SwapLayers(
    map,
    (ma, n, before) => {
      const source = `deeptime-dem-${n}`
      map.addSource(source, {
        type: 'raster-dem',
        tiles: [`${PROTOCOL}://${ma}/{z}/{x}/{y}`],
        tileSize: TILE_SIZE,
        encoding: 'terrarium',
        maxzoom: MAX_TILE_ZOOM,
      })
      const relief = `deeptime-relief-${n}`
      const shade = `deeptime-shade-${n}`
      map.addLayer(
        { id: relief, type: 'color-relief', source, paint: { 'color-relief-color': RELIEF } },
        before,
      )
      map.addLayer(
        {
          id: shade,
          type: 'hillshade',
          source,
          paint: {
            'hillshade-exaggeration': 0.4,
            'hillshade-shadow-color': 'rgba(0, 0, 0, 0.5)',
            'hillshade-highlight-color': 'rgba(255, 255, 255, 0.15)',
          },
        },
        before,
      )
      return { source, layers: [relief, shade] }
    },
    () => bottomLayerId(map),
  )
}
