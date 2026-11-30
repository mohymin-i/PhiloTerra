import { describe, expect, it } from 'vitest'
import { axisMargin, niceTicks } from './scale'

describe('chart scales', () => {
  it('pick round ticks', () => {
    expect(niceTicks(0, 100, 4)).toEqual([0, 25, 50, 75, 100])
    expect(niceTicks(-5, 15, 4)).toEqual([-5, 0, 5, 10, 15])
  })

  it('leave room for the longest axis label', () => {
    expect(axisMargin(['0 mm', '50 mm', '100 mm'])).toBeGreaterThan(axisMargin(['0', '5']))
    expect(axisMargin(['100 mm'])).toBeGreaterThanOrEqual(6 * 6)
    expect(axisMargin([])).toBe(30)
  })
})
