import type { LayerDef } from '../types'
import { SeaLevelPanel } from './SeaLevelPanel'
import { SEA_LEVEL_RANGE } from '../../data/earth'
import { PREHISTORY_MIN_YEAR } from '../../time/time'

export const seaLevelLayer: LayerDef = {
  id: 'sealevel',
  name: 'Elevation & sea level',
  category: 'Earth',
  description:
    'How high the place is, and how high the sea stood there through the ice ages, or may stand by 2150.',
  supportsYear: (year) => year >= PREHISTORY_MIN_YEAR && year <= SEA_LEVEL_RANGE[1],
  Panel: SeaLevelPanel,
}
