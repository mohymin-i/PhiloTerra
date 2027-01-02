/**
 * What the app and scripts/build-borders-data.ts share about the historical
 * borders (so this module imports nothing): file names and polity tints.
 */

/**
 * A borders file's name from its first period: "bc3400" for 3400 BCE
 * (astronomical −3399), "bc322-55" within a year BCE, "1945-35342" for a period from a day in 1945 (1945.35342).
 */
export function borderFileName(start: number): string {
  return (start < 1 ? `bc${+(1 - start).toFixed(5)}` : `${start}`).replace('.', '-')
}

/** How many tints polities are drawn in (src/layers/borders/mapData.ts). */
export const TINT_COUNT = 8

/**
 * A polity's usual tint, from its name, so it keeps its colour from one year
 * to the next. The build swaps it where a neighbour already has it.
 */
export function colorIndex(name: string): number {
  let h = 0
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return h % TINT_COUNT
}
