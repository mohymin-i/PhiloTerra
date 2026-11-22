import type { LayerDef } from '../types'
import { EarthquakesMapLayer } from './EarthquakesMapLayer'
import { EarthquakesPanel } from './EarthquakesPanel'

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
