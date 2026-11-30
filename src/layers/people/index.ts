import type { LayerDef } from '../types'
import { PeoplePanel } from './PeoplePanel'
import { preloadPeopleIndex } from '../../data/history'

export const peopleLayer: LayerDef = {
  id: 'people',
  name: 'People',
  category: 'History',
  description: 'Notable people born or died near the selected place (from Wikidata).',
  // The dataset starts around 3500 BCE.
  supportsYear: (year) => year >= -4000,
  Panel: PeoplePanel,
  preload: preloadPeopleIndex,
}
