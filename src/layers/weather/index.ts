import type { LayerDef } from '../types'
import { WeatherPanel } from './WeatherPanel'
import { preloadClimateIndex } from '../../data/climate'
import { HISTORICAL_MIN_YEAR } from '../../time/time'

export const weatherLayer: LayerDef = {
  id: 'weather',
  name: 'Weather & climate',
  category: 'Weather',
  description:
    'Forecast now, recorded weather since 1940, projections to 2050, and the typical climate (Open-Meteo).',
  // Before history the place was elsewhere, under another climate: today's says nothing of it.
  supportsYear: (year) => year >= HISTORICAL_MIN_YEAR,
  Panel: WeatherPanel,
  preload: preloadClimateIndex,
}
