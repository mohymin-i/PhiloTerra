import type { ComponentType } from 'react'
import type { Map as MlMap } from 'maplibre-gl'
import type { Place } from '../state/store'

export type LayerCategory =
  'Reference' | 'Place' | 'Weather' | 'Sky' | 'History' | 'Earth' | 'Culture'

export interface MapLayerProps {
  map: MlMap
  year: number
}

export interface PanelProps {
  place: Place
  year: number
}

/**
 * One feature of the app. A layer can draw on the globe (MapLayer), add a
 * section to the place panel (Panel), or both. Each feature lives in its own
 * folder under src/layers/ and is listed in src/layers/registry.ts.
 */
export interface LayerDef {
  id: string
  name: string
  category: LayerCategory
  description?: string
  /** Whether this layer has data for the given year. Defaults to always. */
  supportsYear?: (year: number) => boolean
  MapLayer?: ComponentType<MapLayerProps>
  /** The layer draws its own place marker (e.g. at an ancient position). */
  hidesPlaceMarker?: boolean
  Panel?: ComponentType<PanelProps>
  /**
   * Fetches what the layer's first use would otherwise wait for (shared
   * indexes, its code), so the first place opens as fast as later ones. Run
   * once the app is idle (src/layers/preload.ts): nothing per place, no API calls.
   */
  preload?: () => Promise<unknown>
}

export function layerSupports(layer: LayerDef, year: number): boolean {
  return layer.supportsYear ? layer.supportsYear(year) : true
}
