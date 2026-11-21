import type { LayerDef } from './types'
import { graticuleLayer } from './graticule'

/** Every feature layer in the app, in menu order. Add new layers here. */
export const LAYERS: LayerDef[] = [graticuleLayer]

export function getLayer(id: string): LayerDef | undefined {
  return LAYERS.find((l) => l.id === id)
}
