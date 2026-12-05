import type { LayerDef } from '../types'
import { DeepTimePanel } from './DeepTimePanel'
import { DeepTimeMapLayer } from './DeepTimeMapLayer'
import { atlas } from '../../data/deepTime'
import { HISTORICAL_MIN_YEAR } from '../../time/time'

export const deepTimeLayer: LayerDef = {
  id: 'deeptime',
  name: 'The Earth in deep time',
  category: 'History',
  description:
    'Continents, seas and mountains from 540 million years ago until 10,000 years ago, from maps drawn by geologists (switch the slider to Deep time).',
  // Deep time picks up where history ends.
  supportsYear: (year) => year < HISTORICAL_MIN_YEAR,
  Panel: DeepTimePanel,
  MapLayer: DeepTimeMapLayer,
  hidesPlaceMarker: true,
  preload: atlas.preload,
}
