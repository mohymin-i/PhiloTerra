import type { LayerDef } from '../types'
import { lazyNamed } from '../lazy'
import { withinDaysOfNow } from '../../time/time'

export const satellitesLayer: LayerDef = {
  id: 'satellites',
  name: 'Space stations',
  category: 'Sky',
  description: 'When the ISS and Tiangong pass over, and which passes you can see.',
  // Orbital elements are only good for predictions within a couple of weeks.
  supportsYear: (year) => withinDaysOfNow(year, 14),
  Panel: lazyNamed(() => import('./SatellitesPanel'), 'SatellitesPanel'),
  preload: () => import('./SatellitesPanel'),
}
