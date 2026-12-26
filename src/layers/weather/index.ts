import type { LayerDef } from '../types'
import { WeatherPanel } from './WeatherPanel'
import { preloadClimateIndex } from '../../data/climate'
import { HOLOCENE_START_YEAR } from '../../time/time'

export const weatherLayer: LayerDef = {
  id: 'weather',
  name: 'Weather & climate',
  category: 'Weather',
  description:
    'Forecast now, recorded weather since 1940, projections to 2050, and the typical climate (Open-Meteo).',
  // Before then there was an ice age, or the place was elsewhere: today's climate says nothing of it.
  supportsYear: (year) => year >= HOLOCENE_START_YEAR,
  Panel: WeatherPanel,
  preload: preloadClimateIndex,
}
