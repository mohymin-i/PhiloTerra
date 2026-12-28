import type { LayerDef } from '../types'
import { VolcanoesPanel } from './VolcanoesPanel'
import { VolcanoesMapLayer } from './VolcanoesMapLayer'

export const volcanoesLayer: LayerDef = {
  id: 'volcanoes',
  name: 'Volcanoes',
  category: 'Earth',
  description:
    'Active in the last 12,000 years (Smithsonian GVP). Red: erupted in the century before; large: that year.',
  supportsYear: (year) => year >= -12_000,
  Panel: VolcanoesPanel,
  MapLayer: VolcanoesMapLayer,
}
