import type { LayerSpecification, Map as MlMap } from 'maplibre-gl'

/** The base style's own layers (streets, water, labels…) per map, as opposed to app overlays. */
const base = new WeakMap<MlMap, ReadonlySet<string>>()

/** How many overlays are hiding each base layer, per map (see `hideBaseLayers`). */
const hiders = new WeakMap<MlMap, Map<string, number>>()

/** Records the base style's layers. Call when the style loads, before any app layer is added. */
export function rememberBaseLayers(map: MlMap): void {
  base.set(map, new Set(map.getStyle().layers.map((l) => l.id)))
  hiders.set(map, new Map())
}

/** Ids of the base map's layers; app overlays are everything else. */
export function baseLayerIds(map: MlMap): ReadonlySet<string> {
  const ids = base.get(map)
  if (!ids) throw new Error('The base layers were not recorded when the style loaded')
  return ids
}

/**
 * The layer just above the style's background. Layers inserted before it sit
 * under everything else, so they can stand in for the base map (deep time)
 * while app overlays stay on top.
 */
export function bottomLayerId(map: MlMap): string | undefined {
  const layers = map.getStyle().layers
  return layers[layers.findIndex((l) => l.type === 'background') + 1]?.id
}

/**
 * Hides the base map's layers that `pick` selects (those the style shows)
 * until the returned function is called. Counted per layer, so two overlays
 * hiding the same layer (deep time, historical borders) can't show it again
 * while the other still needs it hidden.
 */
export function hideBaseLayers(
  map: MlMap,
  pick: (layer: LayerSpecification) => boolean,
): () => void {
  const ids = baseLayerIds(map)
  const counts = hiders.get(map)!
  const mine = map
    .getStyle()
    .layers.filter(
      (l) => ids.has(l.id) && pick(l) && (counts.has(l.id) || l.layout?.visibility !== 'none'),
    )
    .map((l) => l.id)
  for (const id of mine) {
    const n = counts.get(id) ?? 0
    counts.set(id, n + 1)
    if (n === 0) map.setLayoutProperty(id, 'visibility', 'none')
  }
  return () => {
    for (const id of mine) {
      const n = (counts.get(id) ?? 1) - 1
      if (n > 0) counts.set(id, n)
      else {
        counts.delete(id)
        if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', 'visible')
      }
    }
  }
}

/** The layer just above the base map's water: what goes under it covers the sea, but no label or road. */
export function aboveWaterId(map: MlMap): string | undefined {
  const layers = map.getStyle().layers
  const ids = baseLayerIds(map)
  const water = layers.findIndex((l) => l.id === waterLayerId(map))
  return layers.slice(water + 1).find((l) => ids.has(l.id))?.id
}

/** The base style's water fill. Layers inserted before it are clipped to the coastline by it. */
export function waterLayerId(map: MlMap): string | undefined {
  const ids = baseLayerIds(map)
  return map
    .getStyle()
    .layers.find(
      (l) =>
        ids.has(l.id) && l.type === 'fill' && 'source-layer' in l && l['source-layer'] === 'water',
    )?.id
}

/** The rasters painting the coastlines of the time: clear wherever today's coast still holds. */
export const COAST_RASTER_PREFIX = 'coast-model-'

/**
 * Where an overlay of areas should go so the coasts stay clean: under the
 * base map's water, which trims coarse coastlines to the real ones. A raster
 * overlay (ocean depth, night lights) covers the water and the land, though,
 * so while one is on, the areas go just above the topmost such raster. The
 * coastlines of the time don't: they repaint only where the coast has moved.
 * `own` are the overlay's layer ids, which never count as the anchor.
 */
export function areaLayerSlot(map: MlMap, own: readonly string[]): string | undefined {
  const ids = baseLayerIds(map)
  const order = map.getLayersOrder()
  let top = -1
  order.forEach((id, i) => {
    if (ids.has(id) || id.startsWith(COAST_RASTER_PREFIX)) return
    if (map.getLayer(id)?.type === 'raster') top = i
  })
  if (top < 0) return waterLayerId(map)
  return order.slice(top + 1).find((id) => !own.includes(id))
}
