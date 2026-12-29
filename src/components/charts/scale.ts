export function linear(d0: number, d1: number, r0: number, r1: number) {
  const k = d1 === d0 ? 0 : (r1 - r0) / (d1 - d0)
  return (v: number) => r0 + (v - d0) * k
}

/** About `count` round tick values covering [min, max]. */
export function niceTicks(min: number, max: number, count = 4): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return []
  if (min === max) return [min]
  const raw = (max - min) / count
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw
  const ticks: number[] = []
  for (let v = Math.ceil(min / step) * step; v <= max + step * 1e-9; v += step) {
    // `|| 0` turns -0 into 0 so axes never show "-0".
    ticks.push(Math.round(v / step) * step || 0)
  }
  return ticks
}

/** The fewest decimals that write every tick as it is (22.5 takes one), so none is rounded off its line. */
export function tickDecimals(ticks: number[]): number {
  const exact = (digits: number) =>
    ticks.every((t) => Math.abs(Number(t.toFixed(digits)) - t) <= Math.abs(t) * 1e-9)
  let digits = 0
  while (digits < 10 && !exact(digits)) digits++
  return digits
}

/** Domain padded to tick boundaries so marks don't touch the plot edge. */
export function niceDomain(values: number[], includeZero = false): [number, number] {
  const finite = values.filter(Number.isFinite)
  let lo = Math.min(...finite, ...(includeZero ? [0] : []))
  let hi = Math.max(...finite, ...(includeZero ? [0] : []))
  if (lo === hi) {
    lo -= 1
    hi += 1
  }
  const ticks = niceTicks(lo, hi)
  const step = ticks.length > 1 ? ticks[1] - ticks[0] : 1
  return [Math.floor(lo / step) * step, Math.ceil(hi / step) * step]
}

/**
 * Left margin wide enough for the y axis's labels ("100 mm", "−10°F"): about
 * 6 px per character at the axes' 10 px font, plus the gap to the plot.
 */
export function axisMargin(labels: string[], min = 30): number {
  const longest = Math.max(0, ...labels.map((l) => l.length))
  return Math.max(min, Math.ceil(longest * 6) + 10)
}
