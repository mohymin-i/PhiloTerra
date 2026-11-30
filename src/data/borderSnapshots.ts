/**
 * The historical-basemaps snapshots and polity tints, shared by the app and
 * scripts/build-borders-data.ts (so this module imports nothing).
 */

/** Snapshot names; "bcN" is N BCE (astronomical year 1 − N). */
export const BORDER_SNAPSHOTS = [
  'bc123000', 'bc10000', 'bc8000', 'bc5000', 'bc4000', 'bc3000', 'bc2000', 'bc1500',
  'bc1000', 'bc700', 'bc500', 'bc400', 'bc323', 'bc300', 'bc200', 'bc100', 'bc1',
  '100', '200', '300', '400', '500', '600', '700', '800', '900', '1000', '1100', '1200',
  '1279', '1300', '1400', '1492', '1500', '1530', '1600', '1650', '1700', '1715', '1783',
  '1800', '1815', '1878', '1880', '1900', '1914', '1920', '1930', '1938', '1945', '1960',
  '1994', '2000', '2010',
] // prettier-ignore

export function snapshotYear(name: string): number {
  return name.startsWith('bc') ? 1 - Number(name.slice(2)) : Number(name)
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
