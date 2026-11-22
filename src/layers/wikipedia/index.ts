import type { LayerDef } from '../types'
import { WikipediaPanel } from './WikipediaPanel'
import { WikipediaMapLayer } from './WikipediaMapLayer'

export const wikipediaLayer: LayerDef = {
  id: 'wikipedia',
  name: 'Wikipedia',
  category: 'Place',
  description: 'Wikipedia articles about things near the selected place.',
  Panel: WikipediaPanel,
  MapLayer: WikipediaMapLayer,
}
