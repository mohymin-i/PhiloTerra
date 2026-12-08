import type { LayerDef } from '../types'
import { CountryPanel } from './CountryPanel'
import { preloadCountries } from '../../data/culture'

export const countryLayer: LayerDef = {
  id: 'country',
  name: 'Country & people',
  category: 'Culture',
  description:
    'The languages, capital, currency, population and living standards of the country there today.',
  // Modern facts; the Historical borders layer covers earlier times.
  supportsYear: (year) => year >= 1900,
  Panel: CountryPanel,
  preload: preloadCountries,
}
