import { ExternalLink, QueryStatus, Separated } from '../../components/ui'
import { LineChart } from '../../components/charts/LineChart'
import { BarChart } from '../../components/charts/BarChart'
import { useQuery } from '../../lib/useQuery'
import { climateNormals } from '../../data/climate'
import {
  CLIMATE_MODEL_LABEL,
  describeWeather,
  forecast,
  seaState,
  snap,
  temperatureProjection,
  weatherOn,
  weatherSourceOn,
  type AnnualMean,
  type DailyWeather,
} from '../../lib/openMeteo'
import {
  convertPrecipitation,
  convertTemperature,
  formatHeight,
  formatInUnit,
  formatPrecipitation,
  formatSnowfall,
  formatSpeed,
  formatTemperature,
  formatTemperatureChange,
  type Units,
} from '../../lib/units'
import { useAppStore } from '../../state/store'
import { formatCalendarYear, isoDate, nowYear, yearToDate } from '../../time/time'
import type { PanelProps } from '../types'
import { FIRST_RECORD_YEAR, weatherMode } from './mode'

const MONTHS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D']
const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
]

/**
 * A day's rain and snow, each in its own unit ("2.1 mm rain", "3.0 cm snow"),
 * or the total where the split isn't known. Empty for a dry day.
 */
function precipitation(d: DailyWeather, units: Units): string[] {
  if (d.rain === null && d.snowfall === null) {
    return d.precip ? [`${formatPrecipitation(d.precip, units)} precipitation`] : []
  }
  return [
    d.rain ? `${formatPrecipitation(d.rain, units)} rain` : '',
    d.snowfall ? `${formatSnowfall(d.snowfall, units)} snow` : '',
  ].filter(Boolean)
}

/** Grid-snapped key: all clicks in one 0.25° cell share requests and cache. */
function cellKey(lat: number, lon: number) {
  return `${snap(lat)},${snap(lon)}`
}

export function WeatherPanel({ place, year }: PanelProps) {
  const mode = weatherMode(year, nowYear())
  return (
    <>
      {mode === 'forecast' && <ForecastView lat={place.lat} lon={place.lon} />}
      {mode === 'historical' && <HistoricalDay lat={place.lat} lon={place.lon} year={year} />}
      {mode === 'projection' && <Projection lat={place.lat} lon={place.lon} year={year} />}
      {mode === 'before-records' && (
        <p className="muted small">
          Weather records start in {FIRST_RECORD_YEAR}. Below is the climate of recent decades, for
          comparison.
        </p>
      )}
      {mode === 'beyond-projections' && (
        <p className="muted small">Climate projections here run to 2050.</p>
      )}
      {mode === 'forecast' && <SeaState lat={place.lat} lon={place.lon} />}
      {mode !== 'before-records' && mode !== 'beyond-projections' && (
        <p className="muted small">
          Weather data by <ExternalLink href="https://open-meteo.com/">Open-Meteo.com</ExternalLink>{' '}
          (CC BY 4.0)
        </p>
      )}
      <Normals lat={place.lat} lon={place.lon} />
    </>
  )
}

function ForecastView({ lat, lon }: { lat: number; lon: number }) {
  const units = useAppStore((s) => s.units)
  const q = useQuery(`fc:${cellKey(lat, lon)}`, () => forecast(lat, lon))
  return (
    <QueryStatus query={q} empty="">
      {(f) => (
        <>
          <div className="now-weather">
            <span className="now-temp">{formatTemperature(f.current.temperature, units)}</span>
            <div>
              <div>{describeWeather(f.current.code)}</div>
              <div className="muted small">
                Feels like {formatTemperature(f.current.feelsLike, units)} · Humidity{' '}
                {f.current.humidity}% · Wind {formatSpeed(f.current.wind, units)}
              </div>
            </div>
          </div>
          <table className="forecast-table">
            <caption className="sr-only">7-day forecast</caption>
            <tbody>
              {f.daily.map((d, i) => (
                <tr key={d.date}>
                  <th scope="row">
                    {i === 0
                      ? 'Today'
                      : new Date(`${d.date}T12:00:00Z`).toLocaleDateString(undefined, {
                          weekday: 'short',
                          timeZone: 'UTC',
                        })}
                  </th>
                  <td className="muted">{d.code !== null && describeWeather(d.code)}</td>
                  <td className="num">
                    {d.max != null && formatTemperature(d.max, units)}{' '}
                    <span className="muted">
                      {d.min != null && formatTemperature(d.min, units)}
                    </span>
                  </td>
                  <td className="num muted">
                    {precipitation(d, units).map((p) => (
                      <div key={p}>{p}</div>
                    ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </QueryStatus>
  )
}

function HistoricalDay({ lat, lon, year }: { lat: number; lon: number; year: number }) {
  const units = useAppStore((s) => s.units)
  // Only shown from 1940 on, well inside JS Date range.
  const date = isoDate(yearToDate(year)!)
  const q = useQuery(`day:${cellKey(lat, lon)}:${date}`, () => weatherOn(lat, lon, date))
  const label = new Date(`${date}T12:00:00Z`).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })
  return (
    <>
      <h4>Weather on {label}</h4>
      <QueryStatus query={q} isEmpty={(d) => d === null} empty="No record for this day.">
        {(d) => (
          <p>
            <Separated by=" · ">
              {[
                d!.code !== null && describeWeather(d!.code),
                d!.max !== null && d!.min !== null && (
                  <>
                    high <strong>{formatTemperature(d!.max, units)}</strong>, low{' '}
                    <strong>{formatTemperature(d!.min, units)}</strong>
                  </>
                ),
                ...precipitation(d!, units),
                // Known to be dry, not merely unknown.
                d!.precip === 0 && 'no rain or snow',
              ]}
            </Separated>
            <span className="muted small"> ({weatherSourceOn(date)})</span>
          </p>
        )}
      </QueryStatus>
    </>
  )
}

/** Mean of the 1991–2020 years, or null if the series has none of them. */
function baseline(series: AnnualMean[]): number | null {
  const ref = series.filter((a) => a.year >= 1991 && a.year <= 2020)
  return ref.length ? ref.reduce((s, a) => s + a.mean, 0) / ref.length : null
}

function Projection({ lat, lon, year }: { lat: number; lon: number; year: number }) {
  const units = useAppStore((s) => s.units)
  const unit = units.temperature
  const q = useQuery(`proj:${cellKey(lat, lon)}`, () => temperatureProjection(lat, lon))
  const y = Math.floor(year)
  return (
    <>
      <h4>Projected climate in {formatCalendarYear(year)}</h4>
      <QueryStatus query={q} isEmpty={(s) => s.length === 0} empty="No projection for this spot.">
        {(series) => {
          const base = baseline(series)
          const point = series.find((a) => a.year === y)
          return (
            <>
              {point && (
                <p>
                  Average temperature <strong>{formatTemperature(point.mean, units, 1)}</strong>
                  {base !== null && (
                    <>
                      , {formatTemperatureChange(point.mean - base, units)} compared with 1991–2020
                    </>
                  )}
                  .
                </p>
              )}
              <LineChart
                label={`Modelled annual mean temperature from ${series[0].year} to ${series.at(-1)!.year}`}
                x={series.map((a) => a.year)}
                series={[
                  {
                    name: 'Annual mean',
                    color: 'var(--series-1)',
                    values: series.map((a) => convertTemperature(a.mean, unit)),
                  },
                ]}
                formatX={(v) => String(v)}
                formatY={(v, decimals) => formatInUnit(v, unit, decimals)}
                markX={y}
                referenceY={
                  base === null
                    ? undefined
                    : { value: convertTemperature(base, unit), label: '1991–2020' }
                }
              />
              <p className="muted small">
                One climate model ({CLIMATE_MODEL_LABEL}); single years vary a lot, so read the
                trend.
              </p>
            </>
          )
        }}
      </QueryStatus>
    </>
  )
}

function SeaState({ lat, lon }: { lat: number; lon: number }) {
  const units = useAppStore((s) => s.units)
  const q = useQuery(`sea:${cellKey(lat, lon)}`, () => seaState(lat, lon))
  // On land the marine API has no data, so there is nothing to show (or wait for).
  if (q.loading || q.data === null) return null
  return (
    <>
      <h4>Sea now</h4>
      <QueryStatus query={q} empty="">
        {(s) => (
          <p>
            Waves <strong>{formatHeight(s!.waveHeight, units)}</strong>
            {s!.wavePeriod !== null && ` every ${Math.round(s!.wavePeriod)} s`}
            {s!.seaTemperature !== null && (
              <>
                {' · '}water <strong>{formatTemperature(s!.seaTemperature, units)}</strong>
              </>
            )}
          </p>
        )}
      </QueryStatus>
    </>
  )
}

function Normals({ lat, lon }: { lat: number; lon: number }) {
  const units = useAppStore((s) => s.units)
  const [temp, precip] = [units.temperature, units.precipitation]
  const q = useQuery(`normals:${cellKey(lat, lon)}`, () => climateNormals(lat, lon))
  return (
    <>
      <h4>Typical climate (1991–2020)</h4>
      <QueryStatus query={q} isEmpty={(n) => n === null} empty="No land climate data here.">
        {(n) => {
          const normals = n!
          return (
            <>
              <LineChart
                label="Average daily high and low temperature by month, 1991 to 2020"
                x={normals.map((n) => n.month)}
                xTicks={[0, 3, 6, 9]}
                series={[
                  {
                    name: 'Low',
                    color: 'var(--series-1)',
                    values: normals.map((n) => convertTemperature(n.low, temp)),
                  },
                  {
                    name: 'High',
                    color: 'var(--series-2)',
                    values: normals.map((n) => convertTemperature(n.high, temp)),
                  },
                ]}
                formatX={(m) => MONTH_NAMES[m]}
                formatY={(v, decimals) => formatInUnit(v, temp, decimals)}
              />
              <p className="chart-title small">
                Precipitation per month <span className="muted">(rain and melted snow)</span>
              </p>
              <BarChart
                label="Average precipitation (rain and melted snow) by month, 1991 to 2020"
                labels={MONTHS}
                values={normals.map((n) => convertPrecipitation(n.precip, precip))}
                color="var(--series-1)"
                formatY={(v, decimals = precip === 'in' ? 1 : 0) =>
                  formatInUnit(v, precip, decimals)
                }
              />
              <details className="small">
                <summary>Show as table</summary>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th scope="col">Month</th>
                      <th scope="col">High</th>
                      <th scope="col">Low</th>
                      <th scope="col">Precip.</th>
                    </tr>
                  </thead>
                  <tbody>
                    {normals.map((n) => (
                      <tr key={n.month}>
                        <th scope="row">{MONTH_NAMES[n.month]}</th>
                        <td>{formatTemperature(n.high, units, 1)}</td>
                        <td>{formatTemperature(n.low, units, 1)}</td>
                        <td>{formatPrecipitation(n.precip, units)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </details>
              <p className="muted small">
                TerraClimate (University of Idaho), sampled every 0.5°: this is one spot near here,
                about 4 km across, so hills, valleys and coasts nearby can differ.
              </p>
            </>
          )
        }}
      </QueryStatus>
    </>
  )
}
