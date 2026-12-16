/**
 * Units of measurement. Data stays in its sources' units (°C, mm of rain,
 * cm of snow, km, m, km/h); every value the app shows is converted and
 * labelled here, in the units picked in Settings: a whole system (metric,
 * SI, imperial) or each quantity on its own.
 */

/** The units each quantity can be shown in, the first being the source's own. */
export const UNIT_CHOICES = {
  temperature: ['°C', '°F', 'K'],
  precipitation: ['mm', 'in'],
  snowfall: ['cm', 'mm', 'in'],
  distance: ['km', 'mi'],
  height: ['m', 'ft'],
  speed: ['km/h', 'm/s', 'mph', 'kn'],
} as const

export type Quantity = keyof typeof UNIT_CHOICES
export type Units = { [Q in Quantity]: (typeof UNIT_CHOICES)[Q][number] }

export const QUANTITY_LABELS: Record<Quantity, string> = {
  temperature: 'Temperature',
  precipitation: 'Rain and precipitation',
  snowfall: 'Snowfall',
  distance: 'Distance',
  height: 'Elevation, depth and waves',
  speed: 'Wind speed',
}

/** Each unit in words, for the settings. */
export const UNIT_NAMES: Record<Units[Quantity], string> = {
  '°C': 'Celsius (°C)',
  '°F': 'Fahrenheit (°F)',
  K: 'kelvin (K)',
  mm: 'millimetres (mm)',
  cm: 'centimetres (cm)',
  in: 'inches (in)',
  km: 'kilometres (km)',
  mi: 'miles (mi)',
  m: 'metres (m)',
  ft: 'feet (ft)',
  'km/h': 'km per hour (km/h)',
  'm/s': 'm per second (m/s)',
  mph: 'miles per hour (mph)',
  kn: 'knots (kn)',
}

export const QUANTITIES = Object.keys(UNIT_CHOICES) as Quantity[]

export type UnitSystem = 'metric' | 'si' | 'imperial'

export const UNIT_SYSTEMS: Record<UnitSystem, { label: string; units: Units }> = {
  metric: {
    label: 'Metric',
    units: {
      temperature: '°C',
      precipitation: 'mm',
      snowfall: 'cm',
      distance: 'km',
      height: 'm',
      speed: 'km/h',
    },
  },
  si: {
    label: 'SI',
    units: {
      temperature: 'K',
      precipitation: 'mm',
      snowfall: 'cm',
      distance: 'km',
      height: 'm',
      speed: 'm/s',
    },
  },
  imperial: {
    label: 'Imperial',
    units: {
      temperature: '°F',
      precipitation: 'in',
      snowfall: 'in',
      distance: 'mi',
      height: 'ft',
      speed: 'mph',
    },
  },
}

export const DEFAULT_UNITS: Units = UNIT_SYSTEMS.metric.units

/** The system a set of units matches, or null for a mix of systems. */
export function unitSystemOf(units: Units): UnitSystem | null {
  const match = (Object.keys(UNIT_SYSTEMS) as UnitSystem[]).find((s) =>
    QUANTITIES.every((q) => UNIT_SYSTEMS[s].units[q] === units[q]),
  )
  return match ?? null
}

/** Saved units, keeping each valid choice; anything else (older or edited data) is the default. */
export function parseUnits(saved: unknown): Units {
  const units = { ...DEFAULT_UNITS }
  if (typeof saved !== 'object' || saved === null) return units
  for (const q of QUANTITIES) {
    const value = (saved as Record<string, unknown>)[q]
    if ((UNIT_CHOICES[q] as readonly unknown[]).includes(value)) {
      ;(units as Record<Quantity, string>)[q] = value as string
    }
  }
  return units
}

// ------------------------------------------------------------- conversion

export function convertTemperature(celsius: number, unit: Units['temperature']): number {
  if (unit === '°F') return (celsius * 9) / 5 + 32
  if (unit === 'K') return celsius + 273.15
  return celsius
}

export function convertPrecipitation(mm: number, unit: Units['precipitation']): number {
  return unit === 'in' ? mm / 25.4 : mm
}

export function convertSnowfall(cm: number, unit: Units['snowfall']): number {
  if (unit === 'mm') return cm * 10
  if (unit === 'in') return cm / 2.54
  return cm
}

export function convertDistance(km: number, unit: Units['distance']): number {
  return unit === 'mi' ? km / 1.609344 : km
}

export function convertHeight(m: number, unit: Units['height']): number {
  return unit === 'ft' ? m / 0.3048 : m
}

export function convertSpeed(kmh: number, unit: Units['speed']): number {
  if (unit === 'm/s') return kmh / 3.6
  if (unit === 'mph') return kmh / 1.609344
  if (unit === 'kn') return kmh / 1.852
  return kmh
}

// ------------------------------------------------------------- formatting

/** `v` to `digits` decimals, without the "-0" that rounding a small negative leaves. */
function fixed(v: number, digits: number): string {
  const s = v.toFixed(digits)
  return Number(s) === 0 ? (0).toFixed(digits) : s
}

/** One decimal below 10 (two below 1 for `fine`), whole numbers with separators above. */
function amount(v: number, fine = false): string {
  const a = Math.abs(v)
  if (fine && a < 1) return fixed(v, 2)
  return a < 10 ? fixed(v, 1) : Math.round(v).toLocaleString()
}

/** A unit after its number: "°C" and "°F" attach, the rest take a space ("294 K", "12 mm"). */
const withUnit = (n: string, unit: string) =>
  unit.startsWith('°') ? `${n}${unit}` : `${n} ${unit}`

/** A value already in `unit` (a chart's tick, say), with its unit. */
export function formatInUnit(value: number, unit: string, digits = 0): string {
  return withUnit(fixed(value, digits), unit)
}

export function formatTemperature(celsius: number, units: Units, digits = 0): string {
  const v = convertTemperature(celsius, units.temperature)
  return withUnit(fixed(v, digits), units.temperature)
}

/**
 * A temperature difference, signed: "+1.2°C", "−0.4°F" (a change in K equals
 * one in °C); one too small to show at a tenth of a degree is "0.0°C".
 */
export function formatTemperatureChange(celsius: number, units: Units): string {
  const v = units.temperature === '°F' ? (celsius * 9) / 5 : celsius
  const size = fixed(Math.abs(v), 1)
  const sign = Number(size) === 0 ? '' : v > 0 ? '+' : '−'
  return withUnit(`${sign}${size}`, units.temperature)
}

export function formatPrecipitation(mm: number, units: Units): string {
  return withUnit(amount(convertPrecipitation(mm, units.precipitation), true), units.precipitation)
}

export function formatSnowfall(cm: number, units: Units): string {
  return withUnit(amount(convertSnowfall(cm, units.snowfall), true), units.snowfall)
}

/** A distance: metres or feet when short, else km or miles. */
export function formatDistance(km: number, units: Units): string {
  if (units.distance === 'mi') {
    const mi = convertDistance(km, 'mi')
    return mi < 0.1 ? `${Math.round(mi * 5280).toLocaleString()} ft` : withUnit(amount(mi), 'mi')
  }
  return km < 1 ? `${Math.round(km * 1000)} m` : withUnit(amount(km), 'km')
}

/** An area, in the distance unit squared: "82,000 km²", "44.6 million km²", or mi² with miles. */
export function formatArea(km2: number, units: Units): string {
  const unit = units.distance === 'mi' ? 'mi²' : 'km²'
  const v = units.distance === 'mi' ? km2 / 1.609344 ** 2 : km2
  const rounded = Number(v.toPrecision(2))
  if (rounded >= 1e6) return `${(v / 1e6).toFixed(1)} million ${unit}`
  return `${rounded.toLocaleString()} ${unit}`
}

/** A height or depth, without its sign (the sentence says above or below). */
export function formatHeight(m: number, units: Units): string {
  return withUnit(amount(Math.abs(convertHeight(m, units.height))), units.height)
}

/**
 * The slow speed of a tectonic plate, in the distance unit's small
 * counterpart: "4.2 cm/yr", or "1.7 in/yr" with miles.
 */
export function formatPlateSpeed(cmPerYear: number, units: Units): string {
  return units.distance === 'mi'
    ? `${(cmPerYear / 2.54).toFixed(1)} in/yr`
    : `${cmPerYear.toFixed(1)} cm/yr`
}

/** A river's flow, in the height unit's cube: "2,300 m³/s", or ft³/s with feet. */
export function formatFlow(m3PerSecond: number, units: Units): string {
  const feet = units.height === 'ft'
  const v = feet ? m3PerSecond * 35.3147 : m3PerSecond
  const rounded = Number(v.toPrecision(2))
  return `${rounded.toLocaleString()} ${feet ? 'ft³/s' : 'm³/s'}`
}

export function formatSpeed(kmh: number, units: Units): string {
  return withUnit(String(Math.round(convertSpeed(kmh, units.speed))), units.speed)
}
