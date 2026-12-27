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
    'Where fossils of humans and their relatives, stone tools and radiocarbon-dated camps are known from, 4 million years ago to 4000 BCE, and how farming spread across western Eurasia (switch the slider to Pre-history).',
  supportsYear: (year) => timeModeOf(year) === 'prehistoric',
  Panel: PrehistoryPanel,
  leadsPanel: true,
  MapLayer: PrehistoryMapLayer,
  preload: loadEarlySites,
}
