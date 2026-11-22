import type { LayerDef } from '../types'
import { skySupportsYear } from '../sky'
import { DayNightLayer } from './DayNightLayer'

export const dayNightLayer: LayerDef = {
  id: 'daynight',
  name: 'Day & night',
  category: 'Sky',
  description: 'Shades the half of the Earth in darkness at the selected moment.',
  supportsYear: skySupportsYear,
  MapLayer: DayNightLayer,
}
