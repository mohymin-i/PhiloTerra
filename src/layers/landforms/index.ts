import type { LayerDef } from '../types'
import { LandformsMapLayer } from './LandformsMapLayer'
import { loadLandforms } from '../../data/earth'
import { HISTORICAL_MIN_YEAR } from '../../time/time'

export const landformsLayer: LayerDef = {
  id: 'landforms',
  name: 'Mountains and landforms',
  category: 'Earth',
  description:
    'Shaded relief, and the names of mountain ranges, deserts, plateaus, plains, valleys, deltas and peninsulas, with notable peaks and their heights (Natural Earth, OpenStreetMap, Mapzen terrain). Tap a name to see what it is.',
  // Deep time draws its own relief.
  supportsYear: (year) => year >= HISTORICAL_MIN_YEAR,
  MapLayer: LandformsMapLayer,
  preload: loadLandforms,
}
