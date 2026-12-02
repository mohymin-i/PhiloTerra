/**
 * The world's map layers, double-buffered: a new frame (or map mode) is
 * drawn in a fresh set of sources and layers underneath the one on show,
 * which is removed only once every tile of the new one has loaded. So the
 * globe never flashes empty, and relief shading never mixes tiles of two
 * frames (MapLibre shades each elevation tile using its neighbours' edges,
 * which leaves seams if those come from another frame).
 */
import type { ExpressionSpecification, Map as MlMap } from 'maplibre-gl'
import { TILE_SIZE, type TileKind } from '../tiles'

export type Mode = 'surface' | 'elevation' | 'zones' | 'temperature' | 'rain' | 'plates' | 'age'

export const PROTOCOL = 'ptworld'

/** The colour tiles each map mode draws under the relief shading (none: tinted by height). */
const COLOR_KIND: Record<Mode, TileKind | null> = {
  surface: 'surface',
  elevation: null,
  zones: 'zones',
  temperature: 'temperature',
  rain: 'rain',
  plates: 'plates',
  age: 'age',
}

// The world map's own colours, like the Earth map's style: a height ramp
// from deep sea to snow.
const RELIEF: ExpressionSpecification = [
  'interpolate',
  ['linear'],
  ['elevation'],
  -8000,
  '#08172e',
  -5000,
  '#0f3460',
  -2500,
  '#1f5d94',
  -200,
  '#4a90c8',
  0,
  '#86c1e6',
  1,
  '#5b8c4a',
  400,
  '#86a35a',
  1200,
  '#c4b47e',
  2500,
  '#9c7c56',
  4000,
  '#8b8079',
  5500,
  '#eceef2',
]

/** A tile URL: the build, frame, kind and climate settings (climateKey, for climate maps). */
const tileUrl = (key: string, frame: number, kind: TileKind, climate: string) =>
  `${PROTOCOL}://${key}/${frame}/${kind}/${climate}/{z}/{x}/{y}`

/** What is on the globe: a frame of the world with that key, under those climate settings. */
export interface Shown {
  key: string
  frame: number
  climate: string
}

interface LayerSet extends Shown {
  sources: string[]
  layers: string[]
  /** Stops waiting for its tiles. */
  stopWaiting?: () => void
}

export class WorldLayers {
  private active: LayerSet | null = null
  private pending: LayerSet | null = null
  private count = 0
  private map: MlMap
  /** Told each time a frame is fully on show. */
  private onShown: (shown: Shown) => void
  /** The layer the tiles go under (the first overlay), if any. */
  private below: string | undefined

  constructor(map: MlMap, onShown: (shown: Shown) => void, below?: string) {
    this.map = map
    this.onShown = onShown
    this.below = below
  }

  /** Starts drawing a frame in a mode; it replaces what's on show once it has loaded. */
  show(key: string, mode: Mode, frame: number, climate: string): void {
    if (this.pending) this.remove(this.pending)
    const set = this.add(key, mode, frame, climate, this.active?.layers[0] ?? this.below)
    this.pending = set
    const onData = () => {
      if (set.sources.every((id) => this.map.isSourceLoaded(id))) this.promote(set)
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
    this.onShown({ key: set.key, frame: set.frame, climate: set.climate })
  }

  private add(
    key: string,
    mode: Mode,
    frame: number,
    climate: string,
    beforeId?: string,
  ): LayerSet {
    const map = this.map
    const n = ++this.count
    const set: LayerSet = { key, frame, climate, sources: [], layers: [] }
    const dem = `world-dem-${n}`
    map.addSource(dem, {
      type: 'raster-dem',
      tiles: [tileUrl(key, frame, 'dem', climate)],
      tileSize: TILE_SIZE,
      encoding: 'terrarium',
      maxzoom: 11,
    })
    set.sources.push(dem)
    const kind = COLOR_KIND[mode]
    if (kind) {
      const color = `world-color-${n}`
      map.addSource(color, {
        type: 'raster',
        tiles: [tileUrl(key, frame, kind, climate)],
        tileSize: TILE_SIZE,
        maxzoom: 7,
      })
      set.sources.push(color)
      map.addLayer({ id: color, type: 'raster', source: color }, beforeId)
      set.layers.push(color)
    } else {
      const relief = `world-relief-${n}`
      map.addLayer(
        {
          id: relief,
          type: 'color-relief',
          source: dem,
          paint: { 'color-relief-color': RELIEF },
        },
        beforeId,
      )
      set.layers.push(relief)
    }
    const shade = `world-shade-${n}`
    map.addLayer(
      {
        id: shade,
        type: 'hillshade',
        source: dem,
        paint: {
          'hillshade-exaggeration': 0.45,
          'hillshade-shadow-color': 'rgba(0, 0, 0, 0.55)',
          'hillshade-highlight-color': 'rgba(255, 255, 255, 0.18)',
        },
      },
      beforeId,
    )
    set.layers.push(shade)
    return set
  }

  private remove(set: LayerSet) {
    set.stopWaiting?.()
    for (const id of set.layers) if (this.map.getLayer(id)) this.map.removeLayer(id)
    for (const id of set.sources) if (this.map.getSource(id)) this.map.removeSource(id)
  }
}
