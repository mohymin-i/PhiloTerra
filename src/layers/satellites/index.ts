import type { LayerDef } from '../types'
import { nowYear } from '../../time/time'
import { SatellitesPanel } from './SatellitesPanel'

/** Orbital elements are only good for predictions within a couple of weeks. */
const WINDOW_YEARS = 14 / 365.25

export const satellitesLayer: LayerDef = {
  id: 'satellites',
  name: 'Space stations',
  category: 'Sky',
  description: 'When the ISS and Tiangong pass over, and which passes you can see.',
  supportsYear: (year) => Math.abs(year - nowYear()) < WINDOW_YEARS,
  Panel: SatellitesPanel,
}
