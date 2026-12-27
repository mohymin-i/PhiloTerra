import type { LayerDef } from '../types'
import { LandformsMapLayer } from './LandformsMapLayer'
import { loadLandforms } from '../../data/earth'
import { PREHISTORY_MIN_YEAR } from '../../time/time'

export const landformsLayer: LayerDef = {
  id: 'landforms',
  name: 'Mountains & landforms',
  category: 'Earth',
  description:
    'Shaded relief, notable peaks, and named ranges, deserts, plains and more. Tap a name to see what it is.',
  // Deep time draws its own relief.
  supportsYear: (year) => year >= PREHISTORY_MIN_YEAR,
  MapLayer: LandformsMapLayer,
  preload: loadLandforms,
}
