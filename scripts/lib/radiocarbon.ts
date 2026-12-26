/**
 * Radiocarbon ages to calendar years. A radiocarbon age isn't a calendar age:
 * the air's carbon-14 has varied, by thousands of years' worth at 40,000, so
 * each is read off a calibration curve (intcal.org's `.14c` files).
 */

/** A calibration curve on an even grid of calendar years before 1950. */
export interface Curve {
  step: number
  /** Radiocarbon age, and its uncertainty, at calendar age `i * step`. */
  age: Float64Array
  sigma: Float64Array
}

const STEP = 10

/** Reads a `.14c` file: calendar age BP, radiocarbon age, its sigma, …, oldest first. */
export function parseCurve(text: string): Curve {
  const points = text
    .split('\n')
    .filter((l) => l.trim() && !l.startsWith('#'))
    .map((l) => l.split(',').map(Number))
    .sort((a, b) => a[0] - b[0])
  if (points.length < 1000 || points.some((p) => !p.slice(0, 3).every(Number.isFinite))) {
    throw new Error('Not a calibration curve')
  }
  const n = Math.floor(points[points.length - 1][0] / STEP) + 1
  const age = new Float64Array(n)
  const sigma = new Float64Array(n)
  let k = 0
  for (let i = 0; i < n; i++) {
    const t = i * STEP
    while (k < points.length - 2 && points[k + 1][0] <= t) k++
    const [a, b] = [points[k], points[k + 1]]
    const f = Math.min(Math.max((t - a[0]) / (b[0] - a[0]), 0), 1)
    age[i] = a[1] + f * (b[1] - a[1])
    sigma[i] = a[2] + f * (b[2] - a[2])
  }
  return { step: STEP, age, sigma }
}

/**
 * The calendar years before 1950 a radiocarbon age stands for, as the middle
 * 95% of its likelihood, [older, younger]; null where it runs off the curve's
 * old end (about 50,000 years), beyond which nothing can be read.
 */
export function calibrate(age: number, error: number, curve: Curve): [number, number] | null {
  const density = new Float64Array(curve.age.length)
  let total = 0
  for (let i = 0; i < density.length; i++) {
    const variance = error * error + curve.sigma[i] * curve.sigma[i]
    const d = age - curve.age[i]
    if (d * d > 25 * variance) continue
    density[i] = Math.exp((-d * d) / (2 * variance)) / Math.sqrt(variance)
    total += density[i]
  }
  if (total === 0) return null
  if (density[density.length - 1] > 0.01 * Math.max(...density)) return null
  const at = (share: number) => {
    let sum = 0
    for (let i = 0; i < density.length; i++) {
      sum += density[i]
      if (sum >= share * total) return i * curve.step
    }
    throw new Error('unreachable')
  }
  return [at(0.975), at(0.025)]
}
