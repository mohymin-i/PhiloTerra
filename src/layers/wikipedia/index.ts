import type { LayerDef } from '../types'
import { WikipediaPanel } from './WikipediaPanel'
import { WikipediaMapLayer } from './WikipediaMapLayer'
import { preloadCountries } from '../../data/culture'

export const wikipediaLayer: LayerDef = {
  id: 'wikipedia',
  name: 'Wikipedia',
  category: 'Place',
  description:
    "Wikipedia's article on the state or empire that held the selected place in the selected year, the one on its state or province today, the nearest articles about landmarks around it (short ones set apart), and articles on the geology, flora and fauna of its area.",
  Panel: WikipediaPanel,
  MapLayer: WikipediaMapLayer,
  // The geology/flora/fauna links use the countries' English names.
  preload: preloadCountries,
}
