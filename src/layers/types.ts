import type { ComponentType } from 'react'
import type { Map as MlMap } from 'maplibre-gl'
import type { LatLon } from '../lib/geo'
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
  /**
   * For a layer that draws the Earth of another time: the present-day place
   * whose ground lay at a point of its map (a click there selects it), or
   * what to say when none did.
   */
  placeAt?: (lat: number, lon: number, year: number) => Promise<LatLon | { none: string }>
  /** And the reverse: where a present-day place's ground lies on its map (flights go there), if anywhere. */
  mapPosition?: (lat: number, lon: number, year: number) => Promise<LatLon | null>
  Panel?: ComponentType<PanelProps>
  /** Its section comes first in the panel: it is what the map of its time is about. */
  leadsPanel?: boolean
  /**
   * Fetches what the layer's first use would otherwise wait for (shared
   * indexes, its code), so the first place opens as fast as later ones. Run
   * once the app is idle (src/layers/preload.ts): nothing per place, no API calls.
   */
  preload?: () => Promise<unknown>
}

/** The active layer, if any, whose map shows the Earth of another time at `year`. */
export function pastLayer(layers: (LayerDef | undefined)[], year: number): LayerDef | undefined {
  return layers.find((l) => l?.placeAt && layerSupports(l, year))
}

export function layerSupports(layer: LayerDef, year: number): boolean {
  return layer.supportsYear ? layer.supportsYear(year) : true
}
