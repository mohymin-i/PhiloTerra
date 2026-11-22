import type { LayerDef } from '../types'
import { EarthquakesPanel } from './EarthquakesPanel'
import { EarthquakesMapLayer } from './EarthquakesMapLayer'

export const earthquakesLayer: LayerDef = {
  id: 'earthquakes',
  name: 'Earthquakes',
  category: 'Earth',
  description:
    "Last week's earthquakes near the present; otherwise that year's magnitude 6+ quakes (USGS, since 1900).",
  supportsYear: (year) => year >= 1900,
  Panel: EarthquakesPanel,
  MapLayer: EarthquakesMapLayer,
}
