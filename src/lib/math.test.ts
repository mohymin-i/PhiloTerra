import { describe, expect, it } from 'vitest'
import { clamp, interpolate, mod, rgbRamp } from './math'

describe('math helpers', () => {
  it('clamps and takes a divisor-signed remainder', () => {
    expect(clamp(5, 0, 1)).toBe(1)
    expect(clamp(-5, 0, 1)).toBe(0)
    expect(mod(-30, 360)).toBe(330)
    expect(mod(725, 360)).toBe(5)
  })

  it('interpolates piecewise, holding the end values outside the stops', () => {
    const stops = [
      [0, 10],
      [10, 20],
      [20, 0],
    ] as const
    expect(interpolate(stops, 5)).toBe(15)
    expect(interpolate(stops, 15)).toBe(10)
    expect(interpolate(stops, -100)).toBe(10)
    expect(interpolate(stops, 100)).toBe(0)
  })

  it('builds colour ramps', () => {
    const ramp = rgbRamp([
      [0, [0, 0, 0]],
      [1, [255, 100, 10]],
    ])
    expect(ramp(0.5)).toBe('rgb(128,50,5)')
    expect(ramp(2)).toBe('rgb(255,100,10)')
  })
})
