import type { LayerDef } from '../types'
import { NightLightsLayer } from './NightLightsLayer'

export const nightLightsLayer: LayerDef = {
  id: 'nightlights',
  name: 'Night lights',
  category: 'Sky',
  description: 'Earth at night from NASA Black Marble (2016): where light pollution comes from.',
  // Modern imagery: hide it when looking at the distant past.
  supportsYear: (year) => year >= 1990,
  MapLayer: NightLightsLayer,
}
