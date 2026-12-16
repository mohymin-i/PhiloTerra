/**
 * The deep-time surface on the map, double-buffered like an invented
 * world's (src/worlds/ui/worldLayers.ts): a new moment loads in a fresh
 * source under the one on show, which is removed once every tile of the
 * new one has arrived. So the globe never flashes empty, and the relief
 * shading never mixes tiles of two moments.
 */
import type { ExpressionSpecification, Map as MlMap } from 'maplibre-gl'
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

interface LayerSet {
  ma: number
  source: string
  layers: string[]
  stopWaiting?: () => void
}

export class SurfaceLayers {
  private active: LayerSet | null = null
  private pending: LayerSet | null = null
  private count = 0
  private map: MlMap
  /** The layer the surface goes under (the base map's first above its background). */
  private below: () => string | undefined

  constructor(map: MlMap, below: () => string | undefined) {
    this.map = map
    this.below = below
  }

  /** Starts drawing the surface at `ma`; it replaces what's on show once it has loaded. */
  show(ma: number): void {
    if (this.pending?.ma === ma || (!this.pending && this.active?.ma === ma)) return
    if (this.pending) this.remove(this.pending)
    const set = this.add(ma, this.active?.layers[0] ?? this.below())
    this.pending = set
    const onData = () => {
      if (this.map.isSourceLoaded(set.source)) this.promote(set)
    }
    this.map.on('sourcedata', onData)
    set.stopWaiting = () => this.map.off('sourcedata', onData)
  }

  dispose(): void {
    if (this.pending) this.remove(this.pending)
    if (this.active) this.remove(this.active)
    this.pending = this.active = null
  }

  private promote(set: LayerSet) {
    if (this.pending !== set) return
    set.stopWaiting?.()
    if (this.active) this.remove(this.active)
    this.active = set
    this.pending = null
  }

  private add(ma: number, beforeId: string | undefined): LayerSet {
    const map = this.map
    const n = ++this.count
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
      beforeId,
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
      beforeId,
    )
    return { ma, source, layers: [relief, shade] }
  }

  private remove(set: LayerSet) {
    set.stopWaiting?.()
    for (const id of set.layers) if (this.map.getLayer(id)) this.map.removeLayer(id)
    if (this.map.getSource(set.source)) this.map.removeSource(set.source)
  }
}
