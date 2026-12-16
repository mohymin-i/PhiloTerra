/**
 * Weather and climate from Open-Meteo (free for non-commercial use, no key).
 *
 * Cost control: coordinates snap to a 0.25° grid (the resolution of the
 * ERA5 reanalysis the archive is read from), and projections are cached for
 * a year.
 * Open-Meteo counts long date ranges as many calls, so climate normals are
 * self-hosted instead (src/data/climate.ts).
 */
import { DAY, FetchError, HOUR, MINUTE, fetchJson } from './fetcher'

export const GRID_DEG = 0.25

export function snap(v: number, step = GRID_DEG): number {
  return Math.round(v / step) * step
}

function grid(lat: number, lon: number): string {
  return `latitude=${snap(lat).toFixed(2)}&longitude=${snap(lon).toFixed(2)}`
}

/** WMO weather interpretation codes, as used by Open-Meteo. */
const WMO: Record<number, string> = {
  0: 'Clear sky',
  1: 'Mainly clear',
  2: 'Partly cloudy',
  3: 'Overcast',
  45: 'Fog',
  48: 'Freezing fog',
  51: 'Light drizzle',
  53: 'Drizzle',
  55: 'Heavy drizzle',
  56: 'Freezing drizzle',
  57: 'Heavy freezing drizzle',
  61: 'Light rain',
  63: 'Rain',
  65: 'Heavy rain',
  66: 'Freezing rain',
  67: 'Heavy freezing rain',
  71: 'Light snow',
  73: 'Snow',
  75: 'Heavy snow',
  77: 'Snow grains',
  80: 'Light showers',
  81: 'Showers',
  82: 'Violent showers',
  85: 'Snow showers',
  86: 'Heavy snow showers',
  95: 'Thunderstorm',
  96: 'Thunderstorm with hail',
  99: 'Thunderstorm with heavy hail',
}

/** A WMO code in words; a code missing from the table is shown as its number. */
export function describeWeather(code: number): string {
  return WMO[code] ?? `Weather code ${code}`
}

export interface DailyWeather {
  date: string
  code: number | null
  max: number | null
  min: number | null
  /** All precipitation, mm of water (rain plus melted snow). */
  precip: number | null
  /** Rain, showers included, mm. */
  rain: number | null
  /** Fresh snow, cm (as it lies, not melted). */
  snowfall: number | null
}

export interface Forecast {
  current: {
    temperature: number
    feelsLike: number
    humidity: number
    wind: number
    code: number
  }
  daily: DailyWeather[]
}

interface DailyBlock {
  time: string[]
  weather_code?: (number | null)[]
  temperature_2m_max: (number | null)[]
  temperature_2m_min: (number | null)[]
  precipitation_sum: (number | null)[]
  rain_sum?: (number | null)[]
  showers_sum?: (number | null)[]
  snowfall_sum?: (number | null)[]
}

/** Rain and showers together, or null if neither is known. */
function rainOn(d: DailyBlock, i: number): number | null {
  const parts = [d.rain_sum?.[i], d.showers_sum?.[i]].filter((v): v is number => v != null)
  return parts.length ? parts.reduce((a, b) => a + b, 0) : null
}

function toDaily(d: DailyBlock): DailyWeather[] {
  return d.time.map((date, i) => ({
    date,
    code: d.weather_code?.[i] ?? null,
    max: d.temperature_2m_max[i],
    min: d.temperature_2m_min[i],
    precip: d.precipitation_sum[i],
    rain: rainOn(d, i),
    snowfall: d.snowfall_sum?.[i] ?? null,
  }))
}

const DAILY_VARS =
  'temperature_2m_max,temperature_2m_min,precipitation_sum,rain_sum,showers_sum,snowfall_sum'

interface ForecastResponse {
  current: {
    temperature_2m: number
    relative_humidity_2m: number
    apparent_temperature: number
    weather_code: number
    wind_speed_10m: number
  }
  daily: DailyBlock
}

export async function forecast(lat: number, lon: number): Promise<Forecast> {
  const url =
    `https://api.open-meteo.com/v1/forecast?${grid(lat, lon)}` +
    '&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m' +
    `&daily=weather_code,${DAILY_VARS}&timezone=auto&forecast_days=7`
  const { current: c, daily } = await fetchJson<ForecastResponse>(url, { ttlMs: 15 * MINUTE })
  return {
    current: {
      temperature: c.temperature_2m,
      feelsLike: c.apparent_temperature,
      humidity: c.relative_humidity_2m,
      wind: c.wind_speed_10m,
      code: c.weather_code,
    },
    daily: toDaily(daily),
  }
}

/** Days before today that the forecast API still serves (the archive lags ~5 days). */
const RECENT_DAYS = 90

/** Whether a past day (YYYY-MM-DD) is recent enough to come from the forecast API. */
function isRecentDay(date: string): boolean {
  return (Date.now() - Date.parse(`${date}T00:00:00Z`)) / DAY < RECENT_DAYS
}

/** Where `weatherOn` reads a day from, to credit it. */
export function weatherSourceOn(date: string): string {
  return isRecentDay(date) ? 'from weather models' : 'ERA5 reanalysis'
}

/**
 * Recorded weather on one day since 1940: the ERA5 reanalysis (ERA5-Land
 * over land), asked for by name, as the archive's default switches to ECMWF
 * forecasts from 2017; days too recent for the archive come from the
 * forecast API's weather models.
 */
export async function weatherOn(
  lat: number,
  lon: number,
  date: string,
): Promise<DailyWeather | null> {
  const recent = isRecentDay(date)
  const base = recent
    ? 'https://api.open-meteo.com/v1/forecast?'
    : 'https://archive-api.open-meteo.com/v1/archive?models=era5_seamless&'
  const url =
    `${base}${grid(lat, lon)}&start_date=${date}&end_date=${date}` +
    `&daily=weather_code,${DAILY_VARS}&timezone=auto`
  const r = await fetchJson<{ daily?: DailyBlock }>(url, { ttlMs: recent ? 6 * HOUR : 365 * DAY })
  return r.daily ? (toDaily(r.daily)[0] ?? null) : null
}

export const CLIMATE_MODEL = 'MRI_AGCM3_2_S'
export const CLIMATE_MODEL_LABEL = 'MRI-AGCM3-2-S (CMIP6 HighResMIP)'
export const PROJECTION_END_YEAR = 2050

export interface AnnualMean {
  year: number
  mean: number
}

/** Calendar-year means of a daily series; years with too few days are dropped. */
export function annualMeans(time: string[], values: (number | null)[]): AnnualMean[] {
  const acc = new Map<number, { sum: number; n: number }>()
  time.forEach((t, i) => {
    const v = values[i]
    if (v == null) return
    const y = Number(t.slice(0, 4))
    const a = acc.get(y) ?? { sum: 0, n: 0 }
    a.sum += v
    a.n++
    acc.set(y, a)
  })
  return [...acc]
    .filter(([, a]) => a.n >= 300)
    .map(([year, a]) => ({ year, mean: a.sum / a.n }))
    .sort((a, b) => a.year - b.year)
}

/**
 * Modelled annual mean temperature, 1991–2050, from one climate model.
 * Starts at 1991 because that is all the 1991–2020 baseline needs; a shorter
 * range costs fewer Open-Meteo call-equivalents. Cached for a year.
 */
export async function temperatureProjection(lat: number, lon: number): Promise<AnnualMean[]> {
  const url =
    `https://climate-api.open-meteo.com/v1/climate?${grid(lat, lon)}` +
    `&start_date=1991-01-01&end_date=${PROJECTION_END_YEAR}-12-31&models=${CLIMATE_MODEL}&daily=temperature_2m_mean`
  const r = await fetchJson<{ daily: { time: string[]; temperature_2m_mean: (number | null)[] } }>(
    url,
    { ttlMs: 365 * DAY },
  )
  return annualMeans(r.daily.time, r.daily.temperature_2m_mean)
}

export interface SeaState {
  waveHeight: number
  waveDirection: number | null
  wavePeriod: number | null
  seaTemperature: number | null
}

/**
 * Current sea state, or null on land: the marine API returns nulls near the
 * coast and inland, and refuses points far from any sea (inland Antarctica).
 */
export async function seaState(lat: number, lon: number): Promise<SeaState | null> {
  const url =
    `https://marine-api.open-meteo.com/v1/marine?${grid(lat, lon)}` +
    '&current=wave_height,wave_direction,wave_period,sea_surface_temperature'
  const r = await fetchJson<{ current?: Record<string, number | null> }>(url, {
    ttlMs: HOUR,
  }).catch((e: unknown) => {
    if (e instanceof FetchError && e.status === 400 && /no data is available/i.test(e.body)) {
      return null
    }
    throw e
  })
  const c = r?.current
  if (!c || c.wave_height == null) return null
  return {
    waveHeight: c.wave_height,
    waveDirection: c.wave_direction ?? null,
    wavePeriod: c.wave_period ?? null,
    seaTemperature: c.sea_surface_temperature ?? null,
  }
}
