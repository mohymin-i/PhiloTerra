import { PROJECTION_END_YEAR } from '../../lib/openMeteo'

export type WeatherMode =
  'forecast' | 'historical' | 'projection' | 'before-records' | 'beyond-projections'

const DAYS = 1 / 365.25
/** ERA5 reanalysis starts in 1940. */
export const FIRST_RECORD_YEAR = 1940

/** Which kind of weather data fits the slider's year. */
export function weatherMode(year: number, now: number): WeatherMode {
  if (year >= now - 1 * DAYS && year <= now + 7 * DAYS) return 'forecast'
  if (year < now) return year >= FIRST_RECORD_YEAR ? 'historical' : 'before-records'
  return year < PROJECTION_END_YEAR + 1 ? 'projection' : 'beyond-projections'
}

export const formatTemp = (c: number) => `${Math.round(c)}°C`
export const formatTempPrecise = (c: number) => `${c.toFixed(1)}°C`
export const formatPrecip = (mm: number) => `${mm < 10 ? mm.toFixed(1) : Math.round(mm)} mm`
