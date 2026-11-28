import { describe, expect, it } from 'vitest'
import { annualMeans, describeWeather, snap } from './openMeteo'
import { cellFor, decode } from '../data/climate'
import { weatherMode } from '../layers/weather/mode'
import { niceDomain, niceTicks } from '../components/charts/scale'

describe('open-meteo helpers', () => {
  it('snaps coordinates to the 0.25° grid', () => {
    expect(snap(41.89)).toBe(42)
    expect(snap(12.49)).toBe(12.5)
    expect(snap(-0.13)).toBe(-0.25)
  })

  it('describes WMO weather codes', () => {
    expect(describeWeather(0)).toBe('Clear sky')
    expect(describeWeather(95)).toBe('Thunderstorm')
    expect(describeWeather(4)).toBe('Weather code 4')
  })

  it('maps coordinates to climate grid cells and decodes them', () => {
    expect(cellFor(41.89, 12.49)).toEqual([96, 385])
    expect(cellFor(-90, 180)[0]).toBe(359)
    expect(cellFor(0, 180)[1]).toBe(0)
    const values = [
      ...Array.from({ length: 12 }, (_, i) => 100 + i),
      ...Array.from({ length: 12 }, () => -25),
      ...Array.from({ length: 12 }, () => 60),
    ]
    expect(decode(values)[1]).toEqual({ month: 1, high: 10.1, low: -2.5, precip: 60 })
  })

  it('computes annual means and drops incomplete years', () => {
    const time: string[] = []
    const values: number[] = []
    for (let d = 0; d < 365; d++) {
      time.push(`2030-${String(1 + Math.floor(d / 31)).padStart(2, '0')}-01`)
      values.push(d % 2 ? 10 : 20)
    }
    time.push('2031-01-01')
    values.push(99)
    expect(annualMeans(time, values)).toEqual([{ year: 2030, mean: expect.closeTo(15, 1) }])
  })
})

describe('weather mode', () => {
  const now = 2026.89
  it('picks the data source for the slider year', () => {
    expect(weatherMode(now, now)).toBe('forecast')
    expect(weatherMode(now + 3 / 365, now)).toBe('forecast')
    expect(weatherMode(1955.2, now)).toBe('historical')
    expect(weatherMode(1492, now)).toBe('before-records')
    expect(weatherMode(2040, now)).toBe('projection')
    expect(weatherMode(2100, now)).toBe('beyond-projections')
  })
})

describe('chart scales', () => {
  it('produces round ticks', () => {
    expect(niceTicks(0, 100, 4)).toEqual([0, 25, 50, 75, 100])
    expect(niceTicks(-3, 31, 4)).toEqual([0, 10, 20, 30])
  })

  it('pads domains to tick boundaries', () => {
    expect(niceDomain([3, 31])).toEqual([0, 40])
    expect(niceDomain([12, 88], true)).toEqual([0, 100])
  })
})
