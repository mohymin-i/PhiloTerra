/**
 * Tiles of a moment, double-buffered: a new moment loads in a fresh source
 * under the one on show, which is removed once every tile of the new one has
 * arrived. So the globe never flashes empty, and never mixes two moments.
 */
import type { Map as MlMap } from 'maplibre-gl'

interface LayerSet {
  moment: number
  source: string
  layers: string[]
  stopWaiting?: () => void
}

export class SwapLayers {
  private active: LayerSet | null = null
  private pending: LayerSet | null = null
  private count = 0
  private map: MlMap
  /** Adds a source for a moment and its layers under `before`; `n` makes their ids unique. */
  private add: (moment: number, n: number, before: string | undefined) => Omit<LayerSet, 'moment'>
  /** The layer the first set goes under. */
  private below: () => string | undefined

  constructor(map: MlMap, add: SwapLayers['add'], below: () => string | undefined) {
    this.map = map
    this.add = add
    this.below = below
  }

  /** Starts drawing a moment; it replaces what's on show once it has loaded. */
  show(moment: number): void {
    if (this.pending?.moment === moment || (!this.pending && this.active?.moment === moment)) return
    if (this.pending) this.remove(this.pending)
    const set: LayerSet = {
      moment,
      ...this.add(moment, ++this.count, this.active?.layers[0] ?? this.below()),
    }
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

  private remove(set: LayerSet) {
    set.stopWaiting?.()
    for (const id of set.layers) if (this.map.getLayer(id)) this.map.removeLayer(id)
    if (this.map.getSource(set.source)) this.map.removeSource(set.source)
  }
}
