import { useEffect } from 'react'
import type { GeoJSONSource, LayerSpecification, Map as MlMap } from 'maplibre-gl'
import type { FeatureCollection } from 'geojson'

/** Layers whose features are clickable; the map skips place selection on them. */
export const INTERACTIVE_PREFIX = 'pt-interactive-'

export const EMPTY: FeatureCollection = { type: 'FeatureCollection', features: [] }

/** Font available in the OpenFreeMap styles' glyph set. */
export const LABEL_FONT = ['Noto Sans Regular']

type LayerWithoutSource = Omit<LayerSpecification, 'source'> & { type: string }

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
    for (const layer of layers) {
      map.addLayer({ ...layer, source: sourceId } as LayerSpecification, beforeId)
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
