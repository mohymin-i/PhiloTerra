/**
 * Builds public/data/prehistory/farming.json: where farming had spread to in
 * western Eurasia between 9600 and 4000 BCE, and by when.
 *
 * Traced from the map of Gronenborn, Horejs, Hoffmann, Börner and Ober (LEIZA
 * and the Austrian Archaeological Institute), version 2027.1, CC BY 4.0,
 * which is published only as an image: https://doi.org/10.5281/zenodo.25379054
 *
 *   node scripts/build-farming-data.ts <LEIZA_OAI_2027-1_nl.tif> [folder for a check image]
 *
 * Download the map by hand from that page: Zenodo turns scripts away.
 *
 * The map paints each phase in one flat colour, so a pixel's colour says its
 * phase. The dates, arrows and rivers drawn over the areas, and their soft
 * edges, go to the nearest area. Runs mapshaper (lib/mapshaper.ts).
 */
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Feature, FeatureCollection, MultiPolygon, Polygon } from 'geojson'
import { fromArrayBuffer } from 'geotiff'
import { PNG } from 'pngjs'
import { AREAS, type Phase, PHASE_COLORS, UNDATED_COLORS } from './lib/farmingAreas.ts'
import { mapshaper } from './lib/mapshaper.ts'
import { components, nearest, opened } from './lib/pixels.ts'

const MAP_MD5 = 'aa4cc1dd32477c562b36afbee2256f27'
const OUT = join(import.meta.dirname, '..', 'public', 'data', 'prehistory', 'farming.json')

/**
 * Where the image lies, in Web Mercator degrees: found by matching its sea to
 * Natural Earth's, the outline it is drawn on (98% of pixels agree).
 */
const DEGREES_PER_PIXEL = 0.0193990003
const WEST = -19.4452571
const NORTH = 79.568492
const longitude = (x: number) => WEST + DEGREES_PER_PIXEL * x
const latitude = (y: number) =>
  (Math.atan(Math.sinh(((NORTH - DEGREES_PER_PIXEL * y) * Math.PI) / 180)) * 180) / Math.PI

const SEA = [163, 169, 181]
/** Pixels the map's frame takes up at each edge. */
const FRAME = 30
/** How far a colour may be from its phase's (sum of the three channels' differences). */
const COLOR_REACH = 22
/** Nothing narrower than twice this is an area (pixels): blurred rims pass through other phases' colours. */
const AREA_RADIUS = 4
/** Nor bare land: the dates are partly written in white. */
const LAND_RADIUS = 7
/** Areas run this far out to sea (pixels), for the app's own finer coast to trim. */
const SEA_MARGIN = 12
/** The most pixels a patch that fits no area may have and be left out; a larger one is an error. */
const SPECK = 500

const [mapFile, checkFolder] = process.argv.slice(2)
if (!mapFile) throw new Error('Give the path of LEIZA_OAI_2027-1_nl.tif, downloaded from Zenodo')
const file = new Uint8Array(readFileSync(mapFile)).buffer
const md5 = createHash('md5').update(new Uint8Array(file)).digest('hex')
if (md5 !== MAP_MD5) throw new Error(`Not the map this was made for: its MD5 is ${md5}`)
const image = await (await fromArrayBuffer(file)).getImage()
const width = image.getWidth()
const height = image.getHeight()
const rgb = (await image.readRasters({ interleave: true, samples: [0, 1, 2] })) as Uint8Array
const size = width * height

const phases = Object.keys(PHASE_COLORS) as Phase[]
const palette = [
  ...phases.flatMap((phase, i) => PHASE_COLORS[phase].map((color) => ({ color, value: i + 1 }))),
  ...UNDATED_COLORS.map((color) => ({ color, value: -1 })),
]
/** What each pixel's colour says: a phase (from 1), bare land (-1), sea (-2), or nothing by itself (0). */
const seen = new Int8Array(size)
const off = (i: number, [r, g, b]: number[]) =>
  Math.abs(rgb[3 * i]! - r!) + Math.abs(rgb[3 * i + 1]! - g!) + Math.abs(rgb[3 * i + 2]! - b!)
for (let i = 0; i < size; i++) {
  const x = i % width
  const y = (i - x) / width
  if (x < FRAME || y < FRAME || x >= width - FRAME || y >= height - FRAME) continue
  if (off(i, SEA) <= 14) {
    seen[i] = -2
    continue
  }
  const [r, g, b] = [rgb[3 * i]!, rgb[3 * i + 1]!, rgb[3 * i + 2]!]
  if (Math.max(r, g, b) - Math.min(r, g, b) <= 6 && Math.min(r, g, b) > 120) {
    seen[i] = -1
    continue
  }
  let best = COLOR_REACH + 1
  for (const { color, value } of palette) {
    const d = off(i, color)
    if (d < best) [best, seen[i]] = [d, value]
  }
}

// Pixels sure of what they are: the middles of areas and of bare land.
const sure = new Int8Array(size)
for (const value of new Set(seen)) {
  if (value === 0 || value === -2) continue
  const kept = opened(seen, value, value === -1 ? LAND_RADIUS : AREA_RADIUS, width)
  for (let i = 0; i < size; i++) if (kept[i]) sure[i] = value
}
// Islands too small for that are what most of their pixels say.
const land = Uint8Array.from(seen, (v) => (v === -2 ? 0 : 1))
for (const island of components(land, width)) {
  if (island.some((i) => sure[i] !== 0)) continue
  const votes = new Map<number, number>()
  for (const i of island) if (seen[i] !== 0) votes.set(seen[i]!, (votes.get(seen[i]!) ?? 0) + 1)
  const [winner] = [...votes].toSorted((a, b) => b[1] - a[1])[0] ?? [-1]
  for (const i of island) sure[i] = winner
}

const toSure = nearest(
  Uint8Array.from(sure, (v) => (v === 0 ? 0 : 1)),
  width,
)
const phaseOf = new Uint8Array(size)
for (let i = 0; i < size; i++) {
  if (seen[i] === -2 && toSure.distance(i) > SEA_MARGIN) continue
  phaseOf[i] = Math.max(0, sure[toSure.index[i]!]!)
}

// Each connected area takes the dates printed on it.
const areaOf = new Uint8Array(size)
const unused = new Set(AREAS)
phases.forEach((phase, p) => {
  const mask = Uint8Array.from(phaseOf, (v) => (v === p + 1 ? 1 : 0))
  for (const pixels of components(mask, width)) {
    if (pixels.length < 100) continue
    let [x, y] = [0, 0]
    for (const i of pixels) {
      x += i % width
      y += Math.floor(i / width)
    }
    const lon = longitude(x / pixels.length)
    const lat = latitude(y / pixels.length)
    const area = AREAS.find(
      (a) =>
        a.phase === phase &&
        (!a.box || (lon >= a.box[0] && lat >= a.box[1] && lon <= a.box[2] && lat <= a.box[3])),
    )
    const at = `${lat.toFixed(1)}, ${lon.toFixed(1)} (${pixels.length} px)`
    // Greyish coasts and islets can pass for a phase's colour.
    if (!area && pixels.length < SPECK) {
      console.log(`Left out: a ${phase} speck at ${at}`)
      continue
    }
    if (!area) throw new Error(`No dates for the ${phase} area at ${at}`)
    console.log(`${phase} at ${at}: ${area.culture}, ${area.bce.join('–')} BCE`)
    unused.delete(area)
    for (const i of pixels) areaOf[i] = AREAS.indexOf(area) + 1
  }
})
if (unused.size) {
  throw new Error(`Not found on the map: ${[...unused].map((a) => a.culture).join('; ')}`)
}

if (checkFolder) {
  const png = new PNG({ width, height })
  for (let i = 0; i < size; i++) {
    const n = areaOf[i]!
    const c = n ? [(n * 67) % 256, (n * 131) % 256, (n * 197) % 256] : null
    for (let k = 0; k < 3; k++) {
      png.data[4 * i + k] = c ? Math.round(0.35 * rgb[3 * i + k]! + 0.65 * c[k]!) : rgb[3 * i + k]!
    }
    png.data[4 * i + 3] = 255
  }
  writeFileSync(join(checkFolder, 'farming-check.png'), PNG.sync.write(png))
}

// Every row of an area's pixels as a box, joined and smoothed by mapshaper.
const boxes: Feature<Polygon>[] = []
for (let y = 0; y < height; y++) {
  for (let x = 0; x < width;) {
    const area = areaOf[y * width + x]!
    const start = x
    while (x < width && areaOf[y * width + x] === area) x++
    if (area === 0) continue
    const [w, e, n, s] = [longitude(start), longitude(x), latitude(y), latitude(y + 1)]
    boxes.push({
      type: 'Feature',
      properties: { area: area - 1 },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [w, n],
            [e, n],
            [e, s],
            [w, s],
            [w, n],
          ],
        ],
      },
    })
  }
}
const work = mkdtempSync(join(tmpdir(), 'farming-'))
try {
  const [input, joined, output] = ['boxes', 'joined', 'areas'].map((f) => join(work, `${f}.json`))
  writeFileSync(input!, JSON.stringify({ type: 'FeatureCollection', features: boxes }))
  // Saved in between, as the ends of the boxes would otherwise all be kept.
  await mapshaper('-i', input!, '-dissolve2', 'area', '-o', joined!, 'format=geojson')
  await mapshaper(
    ...['-i', joined!, '-simplify', 'interval=5000', 'keep-shapes', '-clean'],
    ...['-filter-islands', 'min-area=150km2', '-sort', 'area'],
    ...['-o', output!, 'format=geojson', 'precision=0.01'],
  )
  const traced = JSON.parse(readFileSync(output!, 'utf8')) as FeatureCollection<
    Polygon | MultiPolygon,
    { area: number }
  >
  const features = traced.features.map(({ geometry, properties }) => {
    const { culture, bce } = AREAS[properties.area]!
    // Astronomical years: 1 BCE is 0.
    const [from, to = from] = bce.map((year) => 1 - year)
    return { type: 'Feature', properties: { culture, from, to }, geometry }
  })
  const text = JSON.stringify({ type: 'FeatureCollection', features })
  writeFileSync(OUT, text)
  console.log(`${features.length} areas, ${Math.round(text.length / 1024)} KB`)
} finally {
  rmSync(work, { recursive: true })
}
