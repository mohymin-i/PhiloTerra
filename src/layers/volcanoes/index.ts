import type { LayerDef } from '../types'
import { VolcanoesPanel } from './VolcanoesPanel'
import { VolcanoesMapLayer } from './VolcanoesMapLayer'

export const volcanoesLayer: LayerDef = {
  id: 'volcanoes',
  name: 'Volcanoes',
  category: 'Earth',
  description:
    'Volcanoes active in the last 12,000 years: large red ones erupting in the year shown, red ones in the century before (Smithsonian GVP).',
  supportsYear: (year) => year >= -12_000,
  Panel: VolcanoesPanel,
  MapLayer: VolcanoesMapLayer,
}
