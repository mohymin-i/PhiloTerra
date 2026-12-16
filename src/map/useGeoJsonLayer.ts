import { useEffect } from 'react'
import type {
  FilterSpecification,
  GeoJSONSource,
  LayerSpecification,
  Map as MlMap,
} from 'maplibre-gl'
import type { FeatureCollection, GeoJsonProperties } from 'geojson'

/** Layers whose features are clickable; the map skips place selection on them. */
export const INTERACTIVE_PREFIX = 'pt-interactive-'

export const EMPTY: FeatureCollection = { type: 'FeatureCollection', features: [] }

/** Fonts available in the OpenFreeMap styles' glyph set. */
export const LABEL_FONT = ['Noto Sans Regular']
export const BOLD_LABEL_FONT = ['Noto Sans Bold']

// Omit over the layer union keeps only common keys, so `filter` is added back.
type LayerWithoutSource = Omit<LayerSpecification, 'source'> & {
  type: string
  filter?: FilterSpecification
  /** Where this layer goes instead of the hook's `beforeId` (undefined: on top). */
  placeBefore?: string | undefined
}

/** A point per item, at `[lon, lat]`, with the given properties; EMPTY before data arrives. */
export function pointFeatures<T extends { lat: number; lon: number }>(
  items: T[] | undefined,
  properties: (item: T) => GeoJsonProperties,
): FeatureCollection {
  if (!items) return EMPTY
  return {
    type: 'FeatureCollection',
    features: items.map((item) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [item.lon, item.lat] },
      properties: properties(item),
    })),
  }
}

/**
 * Adds a GeoJSON source plus layers for the component's lifetime and keeps
 * the source's data in sync. Layers go on top, or just below `beforeId`.
 */
export function useGeoJsonLayer(
  map: MlMap,
  sourceId: string,
  data: FeatureCollection,
  layers: LayerWithoutSource[],
  beforeId?: string,
) {
  useEffect(() => {
    map.addSource(sourceId, { type: 'geojson', data: EMPTY })
    for (const spec of layers) {
      const { placeBefore, ...layer } = spec
      const before = Object.hasOwn(spec, 'placeBefore') ? placeBefore : beforeId
      map.addLayer({ ...layer, source: sourceId } as LayerSpecification, before)
    }
    return () => {
      for (const layer of layers) if (map.getLayer(layer.id)) map.removeLayer(layer.id)
      if (map.getSource(sourceId)) map.removeSource(sourceId)
    }
    // Layer specs are static per component; re-adding on every render would flicker.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [map, sourceId])

  useEffect(() => {
    map.getSource<GeoJSONSource>(sourceId)?.setData(data)
  }, [map, sourceId, data])
}
