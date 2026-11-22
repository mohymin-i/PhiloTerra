import type { LayerDef } from '../types'
import { WikipediaMapLayer } from './WikipediaMapLayer'
import { WikipediaPanel } from './WikipediaPanel'

export const wikipediaLayer: LayerDef = {
  id: 'wikipedia',
  name: 'Wikipedia',
  category: 'Place',
  description: 'Wikipedia articles about things near the selected place.',
  Panel: WikipediaPanel,
  MapLayer: WikipediaMapLayer,
}
