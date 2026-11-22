import type { LayerDef } from '../types'
import { SpeciesPanel } from './SpeciesPanel'

export const speciesLayer: LayerDef = {
  id: 'species',
  name: 'Wildlife',
  category: 'Earth',
  description: 'Plants and animals people have recorded nearby (iNaturalist).',
  // Present-day sightings: hide them for the distant past.
  supportsYear: (year) => year >= 1990,
  Panel: SpeciesPanel,
}
