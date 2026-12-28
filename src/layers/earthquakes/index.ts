import type { LayerDef } from '../types'
import { EarthquakesPanel } from './EarthquakesPanel'
import { EarthquakesMapLayer } from './EarthquakesMapLayer'

export const earthquakesLayer: LayerDef = {
  id: 'earthquakes',
  name: 'Earthquakes',
  category: 'Earth',
  description:
    'Last week’s earthquakes, and each year’s of magnitude 6 or more back to 1900 (USGS).',
  supportsYear: (year) => year >= 1900,
  Panel: EarthquakesPanel,
  MapLayer: EarthquakesMapLayer,
}
