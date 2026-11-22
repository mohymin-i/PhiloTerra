import type { LayerDef } from '../types'
import { BordersPanel } from './BordersPanel'
import { BordersMapLayer } from './BordersMapLayer'

export const bordersLayer: LayerDef = {
  id: 'borders',
  name: 'Historical borders',
  category: 'History',
  description: 'Countries and empires as they were in the selected year.',
  // The base map already shows today's borders.
  supportsYear: (year) => year >= -123_000 && year < 2000,
  Panel: BordersPanel,
  MapLayer: BordersMapLayer,
}
