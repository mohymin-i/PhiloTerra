import type { LayerDef } from '../types'
import { WikipediaPanel } from './WikipediaPanel'
import { WikipediaMapLayer } from './WikipediaMapLayer'
import { preloadCountries } from '../../data/culture'

export const wikipediaLayer: LayerDef = {
  id: 'wikipedia',
  name: 'Wikipedia',
  category: 'Place',
  description:
    'Articles about the place, the state that held it then, landmarks nearby, and the geology, flora and fauna of its area.',
  Panel: WikipediaPanel,
  MapLayer: WikipediaMapLayer,
  // The geology/flora/fauna links use the countries' English names.
  preload: preloadCountries,
}
