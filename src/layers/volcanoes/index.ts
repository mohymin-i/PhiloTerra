import type { LayerDef } from '../types'
import { VolcanoesMapLayer } from './VolcanoesMapLayer'
import { VolcanoesPanel } from './VolcanoesPanel'

export const volcanoesLayer: LayerDef = {
  id: 'volcanoes',
  name: 'Volcanoes',
  category: 'Earth',
  description:
    'Volcanoes active in the last 12,000 years; red ones have erupted since 1500 (Smithsonian GVP).',
  supportsYear: (year) => year >= -12_000,
  Panel: VolcanoesPanel,
  MapLayer: VolcanoesMapLayer,
}
