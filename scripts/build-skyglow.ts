/**
 * Builds public/data/sky/skyglow.png: an *estimate* of artificial sky glow
 * on a 0.25° grid, used to dim the planetarium and rate sky darkness.
 *
 * Source: NASA Black Marble 2016 (VIIRS night lights, public domain), read
 * from NASA GIBS map tiles at zoom 4. Light from towns spreads through the
 * atmosphere, so the night-lights brightness is blurred at two scales
 * (~25 km and ~80 km) as a rough skyglow model. (The World Atlas of Night Sky
 * Brightness would be more accurate, but its licence forbids redistribution.)
 *
 *   node scripts/build-skyglow.ts
 */
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { PNG } from 'pngjs'

const OUT = join(import.meta.dirname, '..', 'public', 'data', 'sky', 'skyglow.png')
const TILE =
  'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level8'
const Z = 4
const N = 2 ** Z // tiles per side
const PX = N * 256 // global mercator width in pixels
const STEP = 0.25
const COLS = 360 / STEP // 1440
const ROWS = 180 / STEP // 720
const MAX_LAT = 85.05

async function tile(x: number, y: number): Promise<PNG> {
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const res = await fetch(`${TILE}/${Z}/${y}/${x}.png`)
      if (res.ok) return PNG.sync.read(Buffer.from(await res.arrayBuffer()))
      console.warn(`tile ${x},${y}: HTTP ${res.status}`)
    } catch (err) {
      console.warn(`tile ${x},${y}: ${(err as Error).message}`)
    }
    await new Promise((r) => setTimeout(r, 3000 * (attempt + 1)))
  }
  throw new Error(`tile ${x},${y} failed`)
}

// 1. Mosaic of artificial-light brightness in web-mercator pixels.
const mosaic = new Float32Array(PX * PX)
for (let ty = 0; ty < N; ty++) {
  for (let tx = 0; tx < N; tx++) {
    const png = await tile(tx, ty)
    for (let y = 0; y < 256; y++) {
      for (let x = 0; x < 256; x++) {
        const i = (y * 256 + x) * 4
        // Artificial light only: city lights are bright and warm, while the
        // natural surface in Black Marble is dim and bluish (R, G < ~50).
        const [r, g, b] = [png.data[i], png.data[i + 1], png.data[i + 2]]
        const light = r >= b ? Math.max(0, (r + g) / 2 - 50) : 0
        mosaic[(ty * 256 + y) * PX + tx * 256 + x] = light
      }
    }
  }
  console.log(`row ${ty + 1}/${N}`)
}

// 2. Resample to an equirectangular grid (row 0 = 90°N), averaging each cell.
const grid = new Float32Array(COLS * ROWS)
const mercY = (lat: number) =>
  ((1 - Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / Math.PI) / 2) * PX
for (let r = 0; r < ROWS; r++) {
  const latTop = 90 - r * STEP
  const latBottom = latTop - STEP
  if (latBottom >= MAX_LAT || latTop <= -MAX_LAT) continue
  const y0 = Math.max(0, Math.floor(mercY(Math.min(latTop, MAX_LAT))))
  const y1 = Math.min(PX - 1, Math.ceil(mercY(Math.max(latBottom, -MAX_LAT))))
  for (let c = 0; c < COLS; c++) {
    const x0 = Math.floor((c / COLS) * PX)
    const x1 = Math.max(x0, Math.floor(((c + 1) / COLS) * PX) - 1)
    let sum = 0
    let n = 0
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        sum += mosaic[y * PX + x]
        n++
      }
    grid[r * COLS + c] = n ? sum / n : 0
  }
}

// 3. Skyglow: Gaussian blurs (three box passes), wrapping in longitude.
function boxBlur(src: Float32Array, radiusCells: number): Float32Array {
  let a = Float32Array.from(src)
  const b = new Float32Array(src.length)
  for (let pass = 0; pass < 3; pass++) {
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        let s = 0
        for (let k = -radiusCells; k <= radiusCells; k++) s += a[r * COLS + ((c + k + COLS) % COLS)]
        b[r * COLS + c] = s / (2 * radiusCells + 1)
      }
    }
    for (let c = 0; c < COLS; c++) {
      for (let r = 0; r < ROWS; r++) {
        let s = 0
        let n = 0
        for (let k = -radiusCells; k <= radiusCells; k++) {
          const rr = r + k
          if (rr < 0 || rr >= ROWS) continue
          s += b[rr * COLS + c]
          n++
        }
        a[r * COLS + c] = s / n
      }
    }
    a = Float32Array.from(a)
  }
  return a
}
const near = boxBlur(grid, 1) // ~25 km
const far = boxBlur(grid, 3) // ~80 km
const glow = near.map((v, i) => 0.6 * v + 0.4 * far[i])

// 4. Encode sqrt-scaled to 8-bit grey for precision in dark areas.
const max = glow.reduce((m, v) => (v > m ? v : m), 0)
const png = new PNG({ width: COLS, height: ROWS, colorType: 0, inputColorType: 0, bitDepth: 8 })
png.data = Buffer.from(glow.map((v) => Math.round(Math.sqrt(v / max) * 255)))
await writeFile(OUT, PNG.sync.write(png, { colorType: 0, inputColorType: 0 }))
console.log(`wrote ${OUT} (max luminance ${max.toFixed(1)})`)
