import type { LayerDef } from '../types'
import { lazyNamed } from '../lazy'
import { skySupportsYear } from '../sky'

export const dayNightLayer: LayerDef = {
  id: 'daynight',
  name: 'Day & night',
  category: 'Sky',
  description: 'Shades the half of the Earth in darkness at the selected moment.',
  supportsYear: skySupportsYear,
  MapLayer: lazyNamed(() => import('./DayNightLayer'), 'DayNightLayer'),
}
