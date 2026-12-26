import { describe, expect, it } from 'vitest'
import { parseCsv } from './csv.ts'
import { calibrate, parseCurve } from './radiocarbon.ts'

/** A made-up curve: radiocarbon ages run 10% young, with a flat stretch at 5,000–5,400. */
const text = ['# CAL BP, 14C age, Sigma']
for (let t = 20_000; t >= 0; t -= 10) {
  const age = t > 5000 && t < 5400 ? 4500 : t * 0.9
  text.push(`${t},${age},10`)
}
const curve = parseCurve(text.join('\n'))

describe('radiocarbon calibration', () => {
  it('reads calendar years off the curve, as a 95% range', () => {
    const [from, to] = calibrate(9000, 40, curve)!
    expect((from + to) / 2).toBeCloseTo(10_000, -2)
    // Two sigma each side, over the curve's slope: about ±90 years.
    expect(from - to).toBeGreaterThan(150)
    expect(from - to).toBeLessThan(210)
  })

  it('widens where the curve is flat', () => {
    const [from, to] = calibrate(4500, 20, curve)!
    expect(from - to).toBeGreaterThan(350)
  })

  it('gives no date beyond the curve’s old end', () => {
    expect(calibrate(18_000, 50, curve)).toBeNull()
    expect(calibrate(40_000, 500, curve)).toBeNull()
  })

  it('refuses a file that is not a curve', () => {
    expect(() => parseCurve('<html>not found</html>')).toThrow()
  })
})

describe('CSV', () => {
  it('reads quoted cells with commas, quotes and line breaks', () => {
    expect(parseCsv('a,b\n"x, ""y""\nz",2\n')).toEqual([{ a: 'x, "y"\nz', b: '2' }])
    expect(() => parseCsv('a,b\n1\n')).toThrow()
  })
})
