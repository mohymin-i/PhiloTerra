/**
 * Climate zones by the Köppen–Geiger classification, with the thresholds
 * of Peel, Finlayson & McMahon (2007, Hydrol. Earth Syst. Sci. 11): from
 * monthly temperatures and yearly rain. Without monthly rain we can't tell
 * dry-summer from dry-winter climates, so the dry (B) threshold uses the
 * even-rain case and the temperate and continental groups aren't split by
 * rainfall season.
 */

export type KoppenGroup = 'A' | 'B' | 'C' | 'D' | 'E'

export interface Zone {
  /** Köppen code: Af, Aw, BWh, BWk, BSh, BSk, Cf, Df, ET, EF (seasonality of rain left out). */
  code: string
  group: KoppenGroup
  name: string
}

/** The zone for a place's 12 monthly temperatures (°C) and yearly rain (mm). */
export function koppen(monthly: ArrayLike<number>, rainMm: number): Zone {
  let hottest = -Infinity
  let coldest = Infinity
  let sum = 0
  for (let m = 0; m < 12; m++) {
    hottest = Math.max(hottest, monthly[m])
    coldest = Math.min(coldest, monthly[m])
    sum += monthly[m]
  }
  const mean = sum / 12
  if (hottest < 10) {
    return hottest < 0
      ? { code: 'EF', group: 'E', name: 'Ice cap' }
      : { code: 'ET', group: 'E', name: 'Tundra' }
  }
  // Dry: rain below 10 × (2 × mean temperature + 14) mm (rain spread evenly).
  const threshold = 2 * mean + 14
  if (rainMm < 10 * threshold) {
    const hot = mean >= 18
    return rainMm < 5 * threshold
      ? { code: hot ? 'BWh' : 'BWk', group: 'B', name: hot ? 'Hot desert' : 'Cold desert' }
      : { code: hot ? 'BSh' : 'BSk', group: 'B', name: hot ? 'Hot steppe' : 'Cold steppe' }
  }
  if (coldest >= 18) {
    // Rainforest needs ≥ 60 mm in its driest month; with yearly rain only,
    // ~2,000 mm a year marks it (Peel et al.'s monsoon/savanna split uses
    // the driest month too).
    return rainMm >= 2000
      ? { code: 'Af', group: 'A', name: 'Tropical rainforest' }
      : { code: 'Aw', group: 'A', name: 'Tropical savanna' }
  }
  if (coldest > 0) return { code: 'Cf', group: 'C', name: 'Temperate' }
  return { code: 'Df', group: 'D', name: hottest >= 22 ? 'Continental' : 'Boreal (taiga)' }
}

/** The zone codes, in a fixed order (zone rasters store an index into this). */
export const ZONE_CODES = ['Af', 'Aw', 'BWh', 'BWk', 'BSh', 'BSk', 'Cf', 'Df', 'ET', 'EF'] as const

/**
 * Natural-looking colours for the Surface map: what covers the ground in
 * each zone (rainforest, savanna, desert, steppe, forest, taiga, tundra, ice).
 */
export const SURFACE_COLORS: Record<string, [number, number, number]> = {
  Af: [38, 92, 46],
  Aw: [128, 140, 66],
  BWh: [214, 189, 140],
  BWk: [186, 170, 138],
  BSh: [184, 166, 106],
  BSk: [165, 158, 118],
  Cf: [76, 128, 62],
  Df: [52, 96, 68],
  ET: [140, 140, 118],
  EF: [236, 240, 244],
}

/**
 * Köppen zone colours as used on standard Köppen–Geiger maps (after Peel
 * et al. 2007), for the Climate zones map.
 */
export const KOPPEN_COLORS: Record<string, [number, number, number]> = {
  Af: [0, 0, 255],
  Aw: [70, 170, 250],
  BWh: [255, 0, 0],
  BWk: [255, 150, 150],
  BSh: [245, 165, 0],
  BSk: [255, 220, 100],
  Cf: [100, 200, 50],
  Df: [0, 190, 190],
  ET: [178, 178, 178],
  EF: [102, 102, 102],
}
