/** Small numeric helpers shared across the app. */

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

/** Remainder with the sign of the divisor: mod(-30, 360) = 330. */
export function mod(n: number, m: number): number {
  return ((n % m) + m) % m
}

/** Points (x, y) of a piecewise-linear curve, sorted by x. */
export type Stops = ReadonlyArray<readonly [number, number]>

/** Piecewise-linear interpolation through `stops`; outside them, the end values. */
export function interpolate(stops: Stops, x: number): number {
  if (x <= stops[0][0]) return stops[0][1]
  for (let i = 1; i < stops.length; i++) {
    const [x0, y0] = stops[i - 1]
    const [x1, y1] = stops[i]
    if (x <= x1) return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0)
  }
  return stops[stops.length - 1][1]
}

/** A colour scale through RGB stops (sorted by x), clamped like `interpolate`. */
export function rgbRamp(
  stops: ReadonlyArray<readonly [number, readonly [number, number, number]]>,
): (x: number) => string {
  const channels = [0, 1, 2].map((c) => stops.map(([x, rgb]) => [x, rgb[c]] as const))
  return (x) => `rgb(${channels.map((ch) => Math.round(interpolate(ch, x))).join(',')})`
}
