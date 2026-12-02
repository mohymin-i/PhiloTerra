import { BORDERS_END, BORDERS_START } from '../../data/borders'
import type { LayerDef } from '../types'
import { BordersPanel } from './BordersPanel'
import { BordersMapLayer } from './BordersMapLayer'

export const bordersLayer: LayerDef = {
  id: 'borders',
  name: 'Historical borders',
  category: 'History',
  description: 'Countries and empires as they were in the selected year.',
  // From the first maps (3400 BCE); the base map shows today's borders.
  supportsYear: (year) => year >= BORDERS_START && year < BORDERS_END,
  Panel: BordersPanel,
  MapLayer: BordersMapLayer,
}
