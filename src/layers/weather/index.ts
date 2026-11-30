import type { LayerDef } from '../types'
import { WeatherPanel } from './WeatherPanel'
import { preloadClimateIndex } from '../../data/climate'

export const weatherLayer: LayerDef = {
  id: 'weather',
  name: 'Weather & climate',
  category: 'Weather',
  description:
    'Forecast now, recorded weather since 1940, projections to 2050, and the typical climate (Open-Meteo).',
  Panel: WeatherPanel,
  preload: preloadClimateIndex,
}
