/**
 * How to read the map of farming's spread (see scripts/build-farming-data.ts):
 * its phases' colours, and the culture and dates of each area, from the dates
 * printed on the map and its legend's names and phases.
 */

/** The colours each phase is painted in, darker where hills or other phases lie beneath. */
export const PHASE_COLORS = {
  ppna: [[89, 9, 6]],
  ppnb: [[163, 59, 7]],
  orange: [
    [216, 124, 14],
    [206, 114, 13],
  ],
  tan: [[201, 144, 83]],
  balkan: [
    [232, 181, 119],
    // Under Linear Pottery's green and Cucuteni's yellow: farmed before either.
    [139, 161, 99],
    [201, 184, 30],
  ],
  earlyCardial: [[36, 49, 122]],
  middleCardial: [[115, 132, 171]],
  lateCardial: [[179, 192, 224]],
  earlyLinear: [[87, 141, 56]],
  lateLinear: [
    [147, 188, 148],
    [129, 175, 136],
    [122, 168, 128],
    // Under Cerny's blue and Cucuteni's yellow.
    [83, 130, 106],
    [168, 186, 29],
  ],
  cerny: [
    [163, 189, 198],
    [154, 178, 187],
    [128, 160, 168],
  ],
  trypillia: [
    [229, 232, 167],
    [216, 219, 158],
  ],
  yellow: [[241, 219, 28]],
} satisfies Record<string, [number, number, number][]>
export type Phase = keyof typeof PHASE_COLORS

/**
 * A pale blue-green along the Rhine, Rhône and Weser, with no date on the map
 * and no such colour in its legend: left out.
 */
export const UNDATED_COLORS = [
  [190, 212, 214],
  [205, 219, 220],
]

export interface Area {
  phase: Phase
  /** West, south, east, north: where the middle of the area lies. Without one, the phase's other areas. */
  box?: [number, number, number, number]
  /** Who the first farmers here were. */
  culture: string
  /**
   * The date printed on the area, or where it has several, the first and last:
   * farming spread across it in between. Areas with none have their phase's
   * first date in the legend.
   */
  bce: [number] | [number, number]
}

/** The first that fits an area counts. */
export const AREAS: Area[] = [
  { phase: 'ppna', culture: 'Pre-Pottery Neolithic A', bce: [9600] },
  { phase: 'ppnb', culture: 'Pre-Pottery Neolithic B', bce: [8300] },
  { phase: 'orange', box: [30, 36, 37, 40], culture: 'Early farmers of Anatolia', bce: [7100] },
  { phase: 'orange', box: [48, 26, 58, 32], culture: 'Early farmers of Iran', bce: [7300] },
  { phase: 'orange', box: [50, 34, 60, 43], culture: 'Early farmers of the Caspian', bce: [6600] },
  { phase: 'orange', box: [28, 39.5, 32, 42], culture: 'Marmara Neolithic', bce: [6600] },
  { phase: 'orange', box: [20, 39, 24, 42], culture: 'Thessalian Neolithic', bce: [6600] },
  { phase: 'orange', culture: 'Aegean Neolithic', bce: [6700] },
  // The rim of an Aegean area over a Balkan one.
  {
    phase: 'tan',
    box: [22, 36, 25, 39],
    culture: 'Early farmers of Greece and the Balkans',
    bce: [6000, 5700],
  },
  { phase: 'tan', culture: 'Thessalian Neolithic', bce: [6400] },
  { phase: 'balkan', box: [38, 37, 52, 44], culture: 'Early farmers of the Caucasus', bce: [6000] },
  // Trypillia's yellow over Linear Pottery's green comes out as the same olive.
  { phase: 'balkan', box: [26, 47.9, 31, 51], culture: 'Later Linear Pottery', bce: [5200, 5100] },
  { phase: 'balkan', culture: 'Early farmers of Greece and the Balkans', bce: [6000, 5700] },
  { phase: 'earlyCardial', box: [2, 41, 11, 46], culture: 'Early Impressed Ware', bce: [5800] },
  { phase: 'earlyCardial', culture: 'Early Impressed Ware', bce: [6000] },
  {
    phase: 'middleCardial',
    box: [-11, 34, -1, 40],
    culture: 'Impressed and Cardial Ware',
    bce: [5500],
  },
  {
    phase: 'middleCardial',
    box: [3, 34, 12, 37.6],
    culture: 'Impressed and Cardial Ware',
    bce: [5500],
  },
  { phase: 'middleCardial', culture: 'Impressed and Cardial Ware', bce: [5600] },
  { phase: 'lateCardial', box: [-10, 36.9, -7, 42.5], culture: 'Late Cardial Ware', bce: [5100] },
  {
    phase: 'lateCardial',
    box: [-9, 32, 1, 35.8],
    culture: 'Early farmers of north-west Africa',
    bce: [5000],
  },
  { phase: 'lateCardial', culture: 'Late Cardial Ware', bce: [5400] },
  { phase: 'earlyLinear', culture: 'Early Linear Pottery', bce: [5400, 5300] },
  // The Dutch yellow over the pale blue-green comes out near Cucuteni's.
  {
    phase: 'lateLinear',
    box: [5, 51.4, 6.3, 52.2],
    culture: 'Early farmers of the Netherlands',
    bce: [4500],
  },
  { phase: 'lateLinear', culture: 'Later Linear Pottery', bce: [5200, 5100] },
  { phase: 'cerny', box: [-3, 45, 4, 52], culture: 'Cerny and Chambon', bce: [4800] },
  { phase: 'trypillia', culture: 'Cucuteni–Trypillia', bce: [4500] },
  {
    phase: 'yellow',
    box: [3, 50, 8, 54],
    culture: 'Early farmers of the Netherlands',
    bce: [4500],
  },
  { phase: 'yellow', box: [-11, 51, -5.4, 56], culture: 'Early farmers of Ireland', bce: [4000] },
  {
    phase: 'yellow',
    box: [-5.4, 49, 3, 60],
    culture: 'Early farmers of Britain',
    bce: [4100, 3900],
  },
  { phase: 'yellow', culture: 'Funnel Beaker', bce: [4100, 4000] },
]
