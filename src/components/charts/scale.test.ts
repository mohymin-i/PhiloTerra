import { describe, expect, it } from 'vitest'
import { formatInUnit } from '../../lib/units'
import { axisMargin, niceDomain, niceTicks, tickDecimals } from './scale'

describe('chart scales', () => {
  it('pick round ticks', () => {
    expect(niceTicks(0, 100, 4)).toEqual([0, 25, 50, 75, 100])
    expect(niceTicks(-5, 15, 4)).toEqual([-5, 0, 5, 10, 15])
  })

  it('label every tick with its own value', () => {
    expect(tickDecimals([26, 28, 30])).toBe(0)
    expect(tickDecimals([26.5, 27, 27.5])).toBe(1)
    expect(tickDecimals([0, 0.25, 0.5])).toBe(2)
    expect(tickDecimals([0, 0.1, 0.2, 0.1 + 0.2])).toBe(1) // 0.30000000000000004
    expect(tickDecimals([1_250_000, 1_500_000])).toBe(0)
    // Every span a chart may have, from hundredths of an inch to millions.
    for (let i = 0; i < 400; i++) {
      const low = -40 + ((i * 7.3) % 70)
      const span = 0.05 * 1.045 ** i
      const ticks = niceTicks(...niceDomain([low, low + span]), 4)
      const labels = ticks.map((t) => formatInUnit(t, '°C', tickDecimals(ticks)))
      expect(new Set(labels).size).toBe(ticks.length)
      labels.forEach((l, k) =>
        expect(Math.abs(parseFloat(l) - ticks[k])).toBeLessThanOrEqual(Math.abs(ticks[k]) * 1e-6),
      )
    }
  })

  it('leave room for the longest axis label', () => {
    expect(axisMargin(['0 mm', '50 mm', '100 mm'])).toBeGreaterThan(axisMargin(['0', '5']))
    expect(axisMargin(['100 mm'])).toBeGreaterThanOrEqual(6 * 6)
    expect(axisMargin([])).toBe(30)
  })
})
