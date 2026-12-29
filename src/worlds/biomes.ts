/**
 * Climate zones by the Köppen–Geiger classification, with the rules of
 * Peel, Finlayson & McMahon (2007, Hydrol. Earth Syst. Sci. 11), from a
 * place's temperature and rain each month. The third letters that split
 * temperate and continental climates by their summers' warmth are left out.
 *
 * Köppen drew the zones to match what grows in them, and most are named for
 * it, so a world without life has the same zones under plainer names, and
 * the colour of its rock instead of its plants.
 */
import type { WorldParams } from './params'

export type KoppenGroup = 'A' | 'B' | 'C' | 'D' | 'E'

/** The zone codes, in a fixed order (zone rasters store an index into this). */
export const ZONE_CODES = [
  'Af',
  'Am',
  'Aw',
  'BWh',
  'BWk',
  'BSh',
  'BSk',
  'Cs',
  'Cw',
  'Cf',
  'Ds',
  'Dw',
  'Df',
  'ET',
  'EF',
] as const
export type ZoneCode = (typeof ZONE_CODES)[number]

export interface Zone {
  /** Köppen code, without the third letter of temperate and continental zones. */
  code: ZoneCode
  group: KoppenGroup
  name: string
}

/** Each zone's name with life and without. */
const NAMES: Record<ZoneCode, [string, string]> = {
  Af: ['Tropical rainforest', 'Tropical, wet all year'],
  Am: ['Tropical monsoon forest', 'Tropical, with a short dry season'],
  Aw: ['Tropical savanna', 'Tropical, with a dry season'],
  BWh: ['Hot desert', 'Hot and very dry'],
  BWk: ['Cold desert', 'Cold and very dry'],
  BSh: ['Hot steppe', 'Hot and dry'],
  BSk: ['Cold steppe', 'Cold and dry'],
  Cs: ['Temperate, with dry summers', 'Temperate, with dry summers'],
  Cw: ['Temperate, with dry winters', 'Temperate, with dry winters'],
  Cf: ['Temperate', 'Temperate'],
  Ds: ['Continental, with dry summers', 'Continental, with dry summers'],
  Dw: ['Continental, with dry winters', 'Continental, with dry winters'],
  Df: ['Continental', 'Continental'],
  ET: ['Tundra', 'Polar, thawing in summer'],
  EF: ['Ice cap', 'Ice cap'],
}

/** The six months from April (0-based), and the other six. */
const APRIL_ON = [3, 4, 5, 6, 7, 8]
const OCTOBER_ON = [9, 10, 11, 0, 1, 2]

/** The zone for a place's 12 monthly temperatures (°C) and rainfalls (mm). */
export function koppen(
  temperature: ArrayLike<number>,
  rain: ArrayLike<number>,
  life: WorldParams['life'] = true,
): Zone {
  let hottest = -Infinity
  let coldest = Infinity
  let sum = 0
  let year = 0
  let driest = Infinity
  for (let m = 0; m < 12; m++) {
    hottest = Math.max(hottest, temperature[m])
    coldest = Math.min(coldest, temperature[m])
    sum += temperature[m]
    year += rain[m]
    driest = Math.min(driest, rain[m])
  }
  const mean = sum / 12
  const zone = (code: ZoneCode): Zone => ({
    code,
    group: code[0] as KoppenGroup,
    // Where summers stay cool, continental forest is taiga.
    name:
      code === 'Df' && life && hottest < 22 ? 'Boreal forest (taiga)' : NAMES[code][life ? 0 : 1],
  })
  if (hottest < 10) return zone(hottest < 0 ? 'EF' : 'ET')

  // Summer is the warmer half of the year.
  let aprilOn = 0
  for (const m of APRIL_ON) aprilOn += temperature[m]
  const northern = aprilOn >= sum / 2
  const half = (months: number[]) => {
    let total = 0
    let dry = Infinity
    let wet = 0
    for (const m of months) {
      total += rain[m]
      dry = Math.min(dry, rain[m])
      wet = Math.max(wet, rain[m])
    }
    return { total, dry, wet }
  }
  const summer = half(northern ? APRIL_ON : OCTOBER_ON)
  const winter = half(northern ? OCTOBER_ON : APRIL_ON)

  // Dry: how much rain a place needs depends on whether it falls in the heat.
  const threshold =
    2 * mean + (winter.total >= 0.7 * year ? 0 : summer.total >= 0.7 * year ? 28 : 14)
  if (year < 10 * threshold) {
    const hot = mean >= 18
    if (year < 5 * threshold) return zone(hot ? 'BWh' : 'BWk')
    return zone(hot ? 'BSh' : 'BSk')
  }
  if (coldest >= 18) {
    if (driest >= 60) return zone('Af')
    return zone(driest >= 100 - year / 25 ? 'Am' : 'Aw')
  }
  const group = coldest > 0 ? 'C' : 'D'
  let drySummer = summer.dry < 40 && summer.dry < winter.wet / 3
  let dryWinter = winter.dry < summer.wet / 10
  if (drySummer && dryWinter) {
    // Both can hold; the wetter half decides.
    drySummer = summer.total <= winter.total
    dryWinter = !drySummer
  }
  return zone(`${group}${drySummer ? 's' : dryWinter ? 'w' : 'f'}`)
}

/**
 * Natural-looking colours for the Surface map: what covers the ground in
 * each zone (rainforest, savanna, desert, steppe, scrub, forest, taiga,
 * tundra, ice).
 */
export const SURFACE_COLORS: Record<ZoneCode, [number, number, number]> = {
  Af: [38, 92, 46],
  Am: [62, 108, 50],
  Aw: [128, 140, 66],
  BWh: [214, 189, 140],
  BWk: [186, 170, 138],
  BSh: [184, 166, 106],
  BSk: [165, 158, 118],
  Cs: [134, 138, 80],
  Cw: [98, 134, 64],
  Cf: [76, 128, 62],
  Ds: [104, 114, 78],
  Dw: [78, 106, 72],
  Df: [52, 96, 68],
  ET: [140, 140, 118],
  EF: [236, 240, 244],
}

/**
 * Bare ground's colours on a world without life, by its rock's lithology
 * factor (rocks.ts): pale granite and gneiss, dark basalt, and grey-buff
 * sandstone and mud. None are rust red: Earth's rocks and soils began to
 * redden only once life had filled its air with oxygen (its first red beds
 * are ~2.3 billion years old: Catling 2014, Treatise on Geochemistry 6).
 */
export function bareGround(factor: number, rainMm: number): [number, number, number] {
  const rock =
    factor <= 0 || factor === 1
      ? [104, 101, 99]
      : factor < 0.6
        ? [160, 152, 147]
        : factor < 1
          ? [141, 134, 129]
          : factor < 1.75
            ? [158, 148, 130]
            : [181, 169, 147]
  // Wet rock is darker, and where it hardly rains pale dust and sand lie about.
  const dry = Math.exp(-Math.max(0, rainMm) / 350)
  const dust = [203, 189, 160]
  return rock.map((v, i) => 0.88 * v + 0.55 * dry * (dust[i] - 0.88 * v)) as [
    number,
    number,
    number,
  ]
}

/**
 * Köppen zone colours as used on standard Köppen–Geiger maps (after Peel
 * et al. 2007), for the Climate zones map.
 */
export const KOPPEN_COLORS: Record<ZoneCode, [number, number, number]> = {
  Af: [0, 0, 255],
  Am: [0, 120, 255],
  Aw: [70, 170, 250],
  BWh: [255, 0, 0],
  BWk: [255, 150, 150],
  BSh: [245, 165, 0],
  BSk: [255, 220, 100],
  Cs: [200, 200, 0],
  Cw: [150, 255, 150],
  Cf: [100, 200, 50],
  Ds: [200, 0, 200],
  Dw: [170, 175, 255],
  Df: [0, 190, 190],
  ET: [178, 178, 178],
  EF: [102, 102, 102],
}
