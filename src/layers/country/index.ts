import type { LayerDef } from '../types'
import { CountryPanel } from './CountryPanel'
import { preloadCountries } from '../../data/culture'

export const countryLayer: LayerDef = {
  id: 'country',
  name: 'Country & people',
  category: 'Culture',
  description: "Today's country: languages, capital, currency, population and living standards.",
  // Modern facts; the Historical borders layer covers earlier times.
  supportsYear: (year) => year >= 1900,
  Panel: CountryPanel,
  preload: preloadCountries,
}
