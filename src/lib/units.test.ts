import { describe, expect, it } from 'vitest'
import {
  DEFAULT_UNITS,
  UNIT_SYSTEMS,
  formatArea,
  formatDistance,
  formatHeight,
  formatPrecipitation,
  formatSnowfall,
  formatFlow,
  formatPlateSpeed,
  formatSpeed,
  formatTemperature,
  formatTemperatureChange,
  parseUnits,
  unitSystemOf,
  type Units,
} from './units'

const metric = UNIT_SYSTEMS.metric.units
const si = UNIT_SYSTEMS.si.units
const imperial = UNIT_SYSTEMS.imperial.units

describe('units', () => {
  it('shows metric by default, with precipitation in millimetres', () => {
    expect(DEFAULT_UNITS).toEqual(metric)
    expect(formatPrecipitation(3.25, DEFAULT_UNITS)).toBe('3.3 mm')
    expect(formatPrecipitation(42.4, DEFAULT_UNITS)).toBe('42 mm')
  })

  it('converts temperatures, and changes in temperature', () => {
    expect(formatTemperature(20, metric)).toBe('20°C')
    expect(formatTemperature(20, imperial)).toBe('68°F')
    expect(formatTemperature(20, si)).toBe('293 K')
    expect(formatTemperature(-3.25, metric, 1)).toBe('-3.3°C')
    expect(formatTemperatureChange(1.5, metric)).toBe('+1.5°C')
    expect(formatTemperatureChange(1.5, imperial)).toBe('+2.7°F')
    expect(formatTemperatureChange(-0.4, si)).toBe('−0.4 K')
  })

  it('never shows a rounded small negative as "-0"', () => {
    expect(formatTemperature(-0.4, metric)).toBe('0°C')
    expect(formatTemperature(-0.04, metric, 1)).toBe('0.0°C')
    expect(formatTemperature(-0.6, metric)).toBe('-1°C')
    expect(formatTemperatureChange(-0.04, metric)).toBe('0.0°C')
    expect(formatTemperatureChange(0, metric)).toBe('0.0°C')
  })

  it('gives rain and snow their own units', () => {
    expect(formatPrecipitation(25.4, imperial)).toBe('1.0 in')
    expect(formatPrecipitation(2, imperial)).toBe('0.08 in')
    expect(formatSnowfall(12, metric)).toBe('12 cm')
    expect(formatSnowfall(2.54, imperial)).toBe('1.0 in')
    expect(formatSnowfall(1.5, { ...metric, snowfall: 'mm' })).toBe('15 mm')
  })

  it('shows short distances in metres or feet', () => {
    expect(formatDistance(0.25, metric)).toBe('250 m')
    expect(formatDistance(3.24, metric)).toBe('3.2 km')
    expect(formatDistance(150, metric)).toBe('150 km')
    expect(formatDistance(0.1, imperial)).toBe('328 ft')
    expect(formatDistance(10, imperial)).toBe('6.2 mi')
  })

  it('shows heights without their sign, speeds and flows', () => {
    expect(formatHeight(-3, metric)).toBe('3.0 m')
    expect(formatHeight(1234, imperial)).toBe(`${(4049).toLocaleString()} ft`)
    expect(formatSpeed(36, metric)).toBe('36 km/h')
    expect(formatSpeed(36, si)).toBe('10 m/s')
    expect(formatSpeed(36, imperial)).toBe('22 mph')
    expect(formatSpeed(37.04, { ...metric, speed: 'kn' })).toBe('20 kn')
    expect(formatPlateSpeed(4.2, metric)).toBe('4.2 cm/yr')
    expect(formatPlateSpeed(2.54, imperial)).toBe('1.0 in/yr')
    expect(formatFlow(2330, metric)).toBe(`${(2300).toLocaleString()} m³/s`)
    expect(formatFlow(100, imperial)).toBe(`${(3500).toLocaleString()} ft³/s`)
  })

  it('shows areas in the distance unit squared, in millions when large', () => {
    expect(formatArea(82_103, metric)).toBe(`${(82_000).toLocaleString()} km²`)
    expect(formatArea(44_579_000, metric)).toBe('44.6 million km²')
    expect(formatArea(2_589_988, imperial)).toBe('1.0 million mi²')
  })

  it('recognises the systems, and a mix of them', () => {
    expect(unitSystemOf(metric)).toBe('metric')
    expect(unitSystemOf(si)).toBe('si')
    expect(unitSystemOf(imperial)).toBe('imperial')
    expect(unitSystemOf({ ...metric, temperature: '°F' })).toBeNull()
  })

  it('keeps valid saved choices and drops the rest', () => {
    expect(parseUnits(null)).toEqual(DEFAULT_UNITS)
    const saved: Partial<Record<keyof Units, unknown>> = { temperature: '°F', speed: 'furlongs' }
    expect(parseUnits(saved)).toEqual({ ...DEFAULT_UNITS, temperature: '°F' })
  })
})
