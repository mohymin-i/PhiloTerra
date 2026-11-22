import type { LayerDef } from '../types'
import { SEA_LEVEL_RANGE } from '../../data/earth'
import { SeaLevelPanel } from './SeaLevelPanel'

export const seaLevelLayer: LayerDef = {
  id: 'sealevel',
  name: 'Elevation & sea level',
  category: 'Earth',
  description:
    'How high the place is, and how the sea has risen since the last ice age or may rise by 2150.',
  supportsYear: (year) => year >= SEA_LEVEL_RANGE[0] && year <= SEA_LEVEL_RANGE[1],
  Panel: SeaLevelPanel,
}
