import type { LayerDef } from '../types'
import { BathymetryLayer } from './BathymetryLayer'

export const bathymetryLayer: LayerDef = {
  id: 'bathymetry',
  name: 'Ocean depth',
  category: 'Earth',
  description: 'The shape of the seafloor and land relief (GEBCO).',
  MapLayer: BathymetryLayer,
}
