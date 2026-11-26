import type { LayerDef } from '../types'
import { WikipediaPanel } from './WikipediaPanel'
import { WikipediaMapLayer } from './WikipediaMapLayer'

export const wikipediaLayer: LayerDef = {
  id: 'wikipedia',
  name: 'Wikipedia',
  category: 'Place',
  description:
    'Wikipedia articles about landmarks near the selected place, and about the geology, flora and fauna of its area.',
  Panel: WikipediaPanel,
  MapLayer: WikipediaMapLayer,
}
