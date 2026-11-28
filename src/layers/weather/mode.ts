import { PROJECTION_END_YEAR } from '../../lib/openMeteo'
import { DAY_IN_YEARS } from '../../time/time'

export type WeatherMode =
  'forecast' | 'historical' | 'projection' | 'before-records' | 'beyond-projections'

/** ERA5 reanalysis starts in 1940. */
export const FIRST_RECORD_YEAR = 1940

/** Which kind of weather data fits the slider's year. */
export function weatherMode(year: number, now: number): WeatherMode {
  if (year >= now - DAY_IN_YEARS && year <= now + 7 * DAY_IN_YEARS) return 'forecast'
  if (year < now) return year >= FIRST_RECORD_YEAR ? 'historical' : 'before-records'
  return year < PROJECTION_END_YEAR + 1 ? 'projection' : 'beyond-projections'
}

export const formatTemp = (c: number) => `${Math.round(c)}°C`
export const formatTempPrecise = (c: number) => `${c.toFixed(1)}°C`
export const formatPrecip = (mm: number) => `${mm < 10 ? mm.toFixed(1) : Math.round(mm)} mm`
