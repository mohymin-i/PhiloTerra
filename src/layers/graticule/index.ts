import type { LayerDef } from '../types'
import { GraticuleLayer } from './GraticuleLayer'

export const graticuleLayer: LayerDef = {
  id: 'graticule',
  name: 'Lat/lon grid',
  category: 'Reference',
  description: 'Lines of latitude and longitude every 15°.',
  MapLayer: GraticuleLayer,
}
