import type { LayerDef } from '../types'
import { BordersPanel } from './BordersPanel'
import { BordersMapLayer } from './BordersMapLayer'
import { inBorderTime } from './useBorders'

export const bordersLayer: LayerDef = {
  id: 'borders',
  name: 'Historical borders',
  category: 'History',
  description: 'Countries and empires as they were in the selected year.',
  // All of history until the base map's borders, today's, take over (pre-history has its
  // own map). Before the first maps (3400 BCE) it still hides today's borders, and says why there are none.
  supportsYear: inBorderTime,
  Panel: BordersPanel,
  MapLayer: BordersMapLayer,
}
