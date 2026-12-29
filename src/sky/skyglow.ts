/**
 * Estimated light pollution from the self-hosted skyglow grid (built from
 * NASA Black Marble 2016 by scripts/build-skyglow.ts). It is a rough model,
 * good to about ±1–2 Bortle classes, and is labelled as an estimate in the UI.
 */
import { fetchFile } from '../lib/fetcher'
import { clamp, interpolate, mod } from '../lib/math'
import { dataUrl, loadOnce } from '../lib/selfHosted'

const COLS = 1440
const ROWS = 720
const STEP = 0.25

/** Upper bounds of the encoded skyglow value for Bortle classes 1–8 (9 above). */
const BORTLE_THRESHOLDS = [10, 22, 40, 58, 78, 100, 125, 160]

/**
 * Naked-eye limiting magnitude by Bortle class (index 0 = class 1). The first
 * three are fainter than the star catalog goes (FAINTEST_STAR), so those skies
 * look alike in the planetarium, which says so.
 */
const BORTLE_LIMIT = [7.6, 7.1, 6.6, 6.1, 5.6, 5.1, 4.6, 4.1, 4.0]

export const BORTLE_LABELS = [
  'excellent dark sky',
  'typical dark sky',
  'rural sky',
  'rural/suburban transition',
  'suburban sky',
  'bright suburban sky',
  'suburban/urban transition',
  'city sky',
  'inner-city sky',
]

export function bortleFromValue(v: number): number {
  const i = BORTLE_THRESHOLDS.findIndex((t) => v < t)
  return i === -1 ? 9 : i + 1
}

export function limitForBortle(bortle: number): number {
  return BORTLE_LIMIT[clamp(bortle, 1, 9) - 1]
}

/**
 * How much of today's artificial light existed in a given year: none before
 * widespread electric lighting (~1880), rising to today's levels by ~1990.
 * A deliberately simple ramp; the imagery itself is from 2016.
 */
export function artificialLightFactor(year: number): number {
  return interpolate(
    [
      [1880, 0],
      [1990, 1],
    ],
    year,
  )
}

/** Limiting magnitude at night for a Bortle class, scaled back for the past. */
export function nightLimit(bortle: number, year: number): number {
  const natural = limitForBortle(1)
  return natural - artificialLightFactor(year) * (natural - limitForBortle(bortle))
}

/**
 * The Bortle class for a given year: today's class, scaled back the way
 * `nightLimit` scales the limiting magnitude (classes 1–8 are 0.5 mag apart).
 */
export function bortleInYear(bortle: number, year: number): number {
  return Math.round(1 + artificialLightFactor(year) * (bortle - 1))
}

/** The grid's pixels (RGBA; the red channel holds the encoded skyglow). */
const loadGrid = loadOnce(async () => {
  const png = new Blob([await fetchFile(dataUrl('sky/skyglow.png'))], { type: 'image/png' })
  const bitmap = await createImageBitmap(png)
  const canvas = document.createElement('canvas')
  canvas.width = bitmap.width
  canvas.height = bitmap.height
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(bitmap, 0, 0)
  return ctx.getImageData(0, 0, COLS, ROWS).data
})

/** Decodes the grid ahead of the first place (see LayerDef.preload). */
export const preloadSkyglow = () => loadGrid()

/** Estimated Bortle class for a place today. */
export async function bortleAt(lat: number, lon: number): Promise<number> {
  const data = await loadGrid()
  const r = clamp(Math.floor((90 - lat) / STEP), 0, ROWS - 1)
  const c = mod(Math.floor((lon + 180) / STEP), COLS)
  return bortleFromValue(data[(r * COLS + c) * 4])
}
