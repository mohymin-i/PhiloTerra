import type { LayerDef } from '../types'
import { SeaLevelPanel } from './SeaLevelPanel'
import { SEA_LEVEL_RANGE } from '../../data/earth'
import { PREHISTORY_MIN_YEAR } from '../../time/time'

export const seaLevelLayer: LayerDef = {
  id: 'sealevel',
  name: 'Elevation & sea level',
  category: 'Earth',
  description: 'The place’s height, and the sea’s level there from the ice ages to 2150.',
  supportsYear: (year) => year >= PREHISTORY_MIN_YEAR && year <= SEA_LEVEL_RANGE[1],
  Panel: SeaLevelPanel,
}
