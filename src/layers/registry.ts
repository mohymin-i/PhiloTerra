import type { LayerDef } from './types'
import { eventsLayer } from './events'
import { graticuleLayer } from './graticule'
import { peopleLayer } from './people'
import { photosLayer } from './photos'
import { wikipediaLayer } from './wikipedia'

/** Every feature layer in the app, in menu order. Add new layers here. */
export const LAYERS: LayerDef[] = [
  wikipediaLayer,
  photosLayer,
  peopleLayer,
  eventsLayer,
  graticuleLayer,
]

export function getLayer(id: string): LayerDef | undefined {
  return LAYERS.find((l) => l.id === id)
}
