import type { LayerDef } from '../types'
import { AuroraPanel } from './AuroraPanel'
import { AuroraMapLayer } from './AuroraMapLayer'
import { nowYear } from '../../time/time'

export const auroraLayer: LayerDef = {
  id: 'aurora',
  name: 'Aurora forecast',
  category: 'Sky',
  description: 'Where the northern and southern lights may be visible in the next hour (NOAA).',
  // A short-range forecast: only meaningful around the present.
  supportsYear: (year) => Math.abs(year - nowYear()) < 1 / 365.25,
  Panel: AuroraPanel,
  MapLayer: AuroraMapLayer,
}
