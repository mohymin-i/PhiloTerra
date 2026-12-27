import { loadEarlySites } from '../../data/prehistory'
import { timeModeOf } from '../../time/time'
import type { LayerDef } from '../types'
import { PrehistoryMapLayer } from './PrehistoryMapLayer'
import { PrehistoryPanel } from './PrehistoryPanel'

export const prehistoryLayer: LayerDef = {
  id: 'prehistory',
  name: 'Early humans',
  category: 'History',
  description:
    'Fossils, stone tools and dated camps from 4 million years ago to 4000 BCE, and the spread of farming across western Eurasia.',
  supportsYear: (year) => timeModeOf(year) === 'prehistoric',
  Panel: PrehistoryPanel,
  leadsPanel: true,
  MapLayer: PrehistoryMapLayer,
  preload: loadEarlySites,
}
