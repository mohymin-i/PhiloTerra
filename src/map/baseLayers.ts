import type { Map as MlMap } from 'maplibre-gl'

/** The base style's own layers (streets, water, labels…) per map, as opposed to app overlays. */
const base = new WeakMap<MlMap, ReadonlySet<string>>()

/** Records the base style's layers. Call when the style loads, before any app layer is added. */
export function rememberBaseLayers(map: MlMap): void {
  base.set(map, new Set(map.getStyle().layers.map((l) => l.id)))
}

/** Ids of the base map's layers; app overlays are everything else. */
export function baseLayerIds(map: MlMap): ReadonlySet<string> {
  return base.get(map) ?? new Set()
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
