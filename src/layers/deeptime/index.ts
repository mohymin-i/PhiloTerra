import type { LayerDef } from '../types'
import { DeepTimePanel } from './DeepTimePanel'
import { DeepTimeMapLayer } from './DeepTimeMapLayer'
import { MAX_MA } from '../../data/deepTime'
import { yearToMa } from '../../time/time'

export const deepTimeLayer: LayerDef = {
  id: 'deeptime',
  name: 'Continents in deep time',
  category: 'History',
  description: 'Where the continents were millions of years ago (switch the slider to Deep time).',
  supportsYear: (year) => {
    const ma = yearToMa(year)
    return ma >= 0.5 && ma <= MAX_MA
  },
  Panel: DeepTimePanel,
  MapLayer: DeepTimeMapLayer,
  hidesPlaceMarker: true,
}
