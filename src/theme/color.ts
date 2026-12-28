/** Colours as theme files write them, and how well one reads on another (WCAG 2). */

/** Red, green and blue (0–255) and opacity (0–1). */
export type Rgba = readonly [number, number, number, number]

const BLACK: Rgba = [0, 0, 0, 1]
const WHITE: Rgba = [255, 255, 255, 1]

const HEX = /^#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i
/** CSS's own white space: `\s` also takes a no-break space, which browsers refuse in a colour. */
const SPACE = String.raw`[ \t\r\n\f]*`
const MAX_LENGTH = 100
const NUMBER = String.raw`(\d+(?:\.\d+)?|\.\d+)`
const RGB = new RegExp(
  String.raw`^rgba?\(${SPACE}${NUMBER}${SPACE},${SPACE}${NUMBER}${SPACE},${SPACE}${NUMBER}${SPACE}(?:,${SPACE}${NUMBER}${SPACE})?\)$`,
  'i',
)

/** A colour written as #rgb, #rgba, #rrggbb, #rrggbbaa, rgb(…) or rgba(…); null if it isn't one. */
export function parseColor(value: unknown): Rgba | null {
  if (typeof value !== 'string') return null
  // (Every real colour is far shorter; themes are kept on the device, which has little room.)
  if (value.length > MAX_LENGTH) return null
  const text = value.trim()
  if (HEX.test(text)) {
    const digits = text.slice(1)
    const long = digits.length < 6 ? digits.replace(/./g, '$&$&') : digits
    const [r, g, b, a = 255] = long.match(/../g)!.map((pair) => parseInt(pair, 16))
    return [r, g, b, a / 255]
  }
  const match = RGB.exec(text)
  if (!match) return null
  const [r, g, b, a = 1] = match.slice(1).flatMap((n) => (n === undefined ? [] : [Number(n)]))
  return r <= 255 && g <= 255 && b <= 255 && a <= 1 ? [r, g, b, a] : null
}

export function formatColor([r, g, b, a]: Rgba): string {
  return a >= 1 ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${Number(a.toFixed(3))})`
}

export const withAlpha = ([r, g, b]: Rgba, a: number): Rgba => [r, g, b, a]

/**
 * Part of the way from one opaque colour to another (`share` 0–1), rounded as
 * it will be written, so its contrast is the one checked.
 */
export function mix(from: Rgba, to: Rgba, share: number): Rgba {
  const channel = (i: 0 | 1 | 2) => Math.round(from[i] + (to[i] - from[i]) * share)
  return [channel(0), channel(1), channel(2), 1]
}

/** What a see-through colour looks like on an opaque one. */
export const over = (top: Rgba, under: Rgba): Rgba => mix(under, top, top[3])

/** Relative luminance of an opaque colour, 0 (black) to 1 (white). */
function luminance([r, g, b]: Rgba): number {
  const linear = (v: number) => {
    const s = v / 255
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b)
}

/** Contrast ratio between two opaque colours, 1 (the same) to 21 (black on white). */
export function contrast(a: Rgba, b: Rgba): number {
  const [x, y] = [luminance(a), luminance(b)]
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

/** Whether white reads better on this than black does. */
export const isDark = (c: Rgba): boolean => contrast(c, WHITE) > contrast(c, BLACK)

/** White on dark colours, black on light ones. */
export const inkFor = (c: Rgba): Rgba => (isDark(c) ? WHITE : BLACK)

/**
 * The colour itself if it has this contrast with every background, or else
 * taken just far enough towards `ink` (white or black) to have it.
 */
export function readable(
  color: Rgba,
  backgrounds: readonly Rgba[],
  ratio: number,
  ink: Rgba,
): Rgba {
  for (let share = 0; share < 1; share += 0.05) {
    const candidate = mix(color, ink, share)
    if (backgrounds.every((on) => contrast(candidate, on) >= ratio)) return candidate
  }
  return ink
}
