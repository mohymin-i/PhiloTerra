import type { LayerDef } from '../types'
import { NightLightsLayer } from './NightLightsLayer'

export const nightLightsLayer: LayerDef = {
  id: 'nightlights',
  name: 'Night lights',
  category: 'Sky',
  description:
    'Earth’s lights at night in 2016 (NASA Black Marble), which show where light pollution comes from.',
  // Modern imagery: hide it when looking at the distant past.
  supportsYear: (year) => year >= 1990,
  MapLayer: NightLightsLayer,
}
