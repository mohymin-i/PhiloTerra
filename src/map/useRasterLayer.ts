import { useEffect } from 'react'
import type { Map as MlMap } from 'maplibre-gl'

interface RasterOptions {
  /** Tile URL template ({z}/{x}/{y} or {bbox-epsg-3857}). */
  tiles: string
  maxzoom: number
  attribution: string
  opacity: number
}

/**
 * Adds a raster tile layer for the component's lifetime, below the first
 * label layer so place names stay readable.
 */
export function useRasterLayer(map: MlMap, id: string, opts: RasterOptions) {
  const { tiles, maxzoom, attribution, opacity } = opts
  useEffect(() => {
    map.addSource(id, { type: 'raster', tiles: [tiles], tileSize: 256, maxzoom, attribution })
    const firstSymbol = map.getStyle().layers.find((l) => l.type === 'symbol')?.id
    map.addLayer(
      { id, type: 'raster', source: id, paint: { 'raster-opacity': opacity } },
      firstSymbol,
    )
    return () => {
      if (map.getLayer(id)) map.removeLayer(id)
      if (map.getSource(id)) map.removeSource(id)
    }
  }, [map, id, tiles, maxzoom, attribution, opacity])
}
