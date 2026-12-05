/**
 * Builds the deep-time maps under public/data/deeptime/:
 *
 *  - maps/<Ma>.bin.gz: Scotese & Wright's (2018) PALEOMAP PaleoDEMs, the
 *    height of the land and the depth of the sea every 5 million years from
 *    today back to 540 Ma on a 1° grid, each point with the plate it rides
 *    on (format in src/deeptime/paleoMap.ts). CC BY 4.0; please cite
 *    Scotese, C.R., and Wright, N., 2018, PALEOMAP Paleodigital Elevation
 *    Models (PaleoDEMS) for the Phanerozoic, PALEOMAP Project.
 *  - rotations.json: the PALEOMAP plate model's rotations (Scotese 2016),
 *    which the PaleoDEMs were drawn on, to carry each map along its plates
 *    between the known times and to find where a place was.
 *  - plates.bin.gz: which of the model's plate polygons each present-day
 *    spot lies in, on a 0.1° grid (format in src/deeptime/plateRaster.ts).
 *  - index.json: the maps' times and names, the plates, and the polygons'
 *    plates and lifetimes.
 *
 * Each map point's plate is the polygon that, carried to the map's time,
 * covers it: the point is turned back to the present on each candidate
 * plate and looked up in the present-day raster. Where two polygons cover
 * the same point (plates overlap in the reconstruction), the one with the
 * higher present-day surface wins, as continents ride over ocean floor;
 * points no polygon covers take their nearest neighbour's plate.
 *
 *   node scripts/build-deeptime-data.ts
 */
import { mkdir, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { gunzipSync, gzipSync } from 'node:zlib'
import { fetchWithRetry } from './lib/fetchRetry.ts'
import { parsePlatePolygons } from './lib/gpml.ts'
import { zipEntries } from './lib/zip.ts'
import {
  carryMap,
  encodeKeyMap,
  HEIGHT,
  pointLat,
  pointLon,
  SIZE,
  WIDTH,
  type KeyMap,
} from '../src/deeptime/paleoMap.ts'
import { existsAt, type PlatePolygon } from '../src/deeptime/polygons.ts'
import {
  encodePlateRaster,
  rasterCell,
  rasterizePolygons,
  type PlateRaster,
} from '../src/deeptime/plateRaster.ts'
import {
  parseRotationFile,
  rotationModel,
  toMatrix,
  toVector,
  totalRotation,
  type Quat,
  type RotationModel,
} from '../src/deeptime/rotations.ts'

const OUT = join(import.meta.dirname, '..', 'public', 'data', 'deeptime')
// EarthByte's copy of the Zenodo record (doi:10.5281/zenodo.5460860), which turns away scripts.
const PALEODEMS =
  'https://www.earthbyte.org/webdav/ftp/Data_Collections/Scotese_Wright_2018_PaleoDEM'
const DEM_CSV = `${PALEODEMS}/PaleoDEMS_long_lat_elev_csv_v2.zip`
// The netCDF edition's file names carry each map's stage name and exact age.
const DEM_NC = `${PALEODEMS}/Scotese_Wright_2018_Maps_1-88_1degX1deg_PaleoDEMS_nc.zip`
const PLATE_MODEL = 'https://earthbyte.org/webdav/ftp/plate-model-repo/paleomap'
/** The plate raster's cells: 0.1°, about 11 km, so places near plate edges get the right plate. */
const RASTER_WIDTH = 3600
const RASTER_HEIGHT = 1800

const download = async (url: string) => {
  console.log(`Downloading ${url}`)
  return Buffer.from(await (await fetchWithRetry(url)).arrayBuffer())
}

/** The one file in a zip whose name ends with `suffix`. */
function only(zip: Buffer, suffix: string): Buffer {
  const found = zipEntries(zip).filter((e) => e.name.endsWith(suffix))
  if (found.length !== 1)
    throw new Error(`Expected one ${suffix} in the archive, found ${found.length}`)
  return found[0].read()
}

/** "LatePermian" → "Late Permian", "KT_Boundary" → "KT boundary". */
function stageName(raw: string): string {
  return raw
    .replace(/_/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/ +/g, ' ')
    .replace(/\bBoundary\b/g, 'boundary')
    .replace(/^./, (c) => c.toUpperCase())
    .trim()
}

/**
 * Each map's stage name and exact age, from the netCDF edition's file names
 * (its map numbers differ from the CSV edition's, so maps are matched by age).
 */
function mapNames(zip: Buffer): { ma: number; name: string }[] {
  const names: { ma: number; name: string }[] = []
  for (const { name } of zipEntries(zip)) {
    const m = /Map[\d.]+_PALEOMAP_1deg_(.+)_([\d.]+)Ma\.nc$/.exec(name)
    if (m) names.push({ ma: Number(m[2]), name: stageName(m[1]) })
  }
  return names
}

/**
 * A PaleoDEM CSV ("lon,lat,elev", 1° steps) on the 360 × 181 grid. Some
 * files repeat 180° E as 180° W (the two are averaged) and some leave out
 * 90° S. A pole is one place, so each pole row becomes the mean of the row
 * next to it (the files hold stray values there, such as 10,500 m at 180° W
 * 90° N).
 */
function readDem(csv: string, name: string): Int16Array {
  const sum = new Float64Array(SIZE)
  const count = new Uint8Array(SIZE)
  for (const line of csv.split(/\r\n|\r|\n/)) {
    if (!/^-?\d/.test(line)) continue
    const [x, y, elev] = line.split(',').map(Number)
    // Some files write 0° as -1.4e-14.
    const [lon, lat] = [Math.round(x), Math.round(y)]
    if (
      ![x, y, elev].every(Number.isFinite) ||
      Math.abs(x - lon) > 1e-6 ||
      Math.abs(y - lat) > 1e-6
    ) {
      throw new Error(`${name}: unreadable line "${line}"`)
    }
    const i = (90 - lat) * WIDTH + (lon === 180 ? 0 : lon + 180)
    sum[i] += elev
    count[i]++
  }
  const out = new Int16Array(SIZE)
  for (let row = 1; row < HEIGHT - 1; row++) {
    for (let col = 0; col < WIDTH; col++) {
      const i = row * WIDTH + col
      if (!count[i]) throw new Error(`${name}: no value at ${pointLat(row)}, ${pointLon(col)}`)
      out[i] = Math.round(sum[i] / count[i])
    }
  }
  for (const [pole, next] of [
    [0, 1],
    [HEIGHT - 1, HEIGHT - 2],
  ]) {
    let mean = 0
    for (let col = 0; col < WIDTH; col++) mean += out[next * WIDTH + col] / WIDTH
    out.fill(Math.round(mean), pole * WIDTH, (pole + 1) * WIDTH)
  }
  return out
}

/** A polygon's present-day bounding cap: its centre and the cosine of its radius. */
function boundingCap(p: PlatePolygon): { centre: [number, number, number]; cos: number } {
  const points = p.rings.flat().map(([lat, lon]) => toVector(lat, lon))
  const c = [0, 0, 0]
  for (const v of points) for (let k = 0; k < 3; k++) c[k] += v[k]
  const n = Math.hypot(c[0], c[1], c[2])
  // A ring round a pole averages to near nothing: give it the whole sphere.
  if (n < 1e-6 * points.length) return { centre: [0, 0, 1], cos: -1 }
  const centre: [number, number, number] = [c[0] / n, c[1] / n, c[2] / n]
  let cos = 1
  for (const v of points)
    cos = Math.min(cos, v[0] * centre[0] + v[1] * centre[1] + v[2] * centre[2])
  // A little slack for edges bulging past their ends between vertices.
  return { centre, cos: Math.cos(Math.min(Math.PI, Math.acos(cos) + 0.02)) }
}

/**
 * Each point of the map at `ma`: the index (into `plateIds`) of the plate
 * whose polygon, carried to `ma`, covers it.
 */
function assignPlates(
  model: RotationModel,
  polygons: readonly PlatePolygon[],
  raster: PlateRaster,
  present: Int16Array,
  plateIndex: Map<number, number>,
  ma: number,
  heights: Int16Array,
): { plates: Uint16Array; land: number; overlapped: number } {
  const cache = new Map<number, Quat>()
  const live = polygons
    .map((p, index) => ({ p, index, cap: boundingCap(p) }))
    .filter(({ p }) => existsAt(p, ma))
    .map((x) => {
      const m = toMatrix(totalRotation(model, x.p.plate, ma, cache))
      const [cx, cy, cz] = x.cap.centre
      // The cap's centre carried to `ma`, and the rotation back to the present (the transpose).
      const centre = [
        m[0] * cx + m[1] * cy + m[2] * cz,
        m[3] * cx + m[4] * cy + m[5] * cz,
        m[6] * cx + m[7] * cy + m[8] * cz,
      ]
      return { ...x, m, centre }
    })
  const plates = new Uint16Array(SIZE)
  const found = new Uint8Array(SIZE)
  let overlapped = 0
  for (let i = 0; i < SIZE; i++) {
    const [x, y, z] = toVector(pointLat(Math.floor(i / WIDTH)), pointLon(i % WIDTH))
    let best = -1
    let bestHeight = -Infinity
    let hits = 0
    for (const { p, index, m, centre, cap } of live) {
      if (x * centre[0] + y * centre[1] + z * centre[2] < cap.cos) continue
      const px = m[0] * x + m[3] * y + m[6] * z
      const py = m[1] * x + m[4] * y + m[7] * z
      const pz = m[2] * x + m[5] * y + m[8] * z
      const lat = Math.atan2(pz, Math.hypot(px, py)) * (180 / Math.PI)
      const lon = Math.atan2(py, px) * (180 / Math.PI)
      if (!raster.lists[raster.cells[rasterCell(raster, lat, lon)]].includes(index)) continue
      hits++
      // Today's surface there, on the 1° grid.
      const today =
        present[
          Math.min(HEIGHT - 1, Math.round(90 - lat)) * WIDTH + (Math.round(lon + 180) % WIDTH)
        ]
      if (today > bestHeight) {
        bestHeight = today
        best = plateIndex.get(p.plate)!
      }
    }
    if (best >= 0) {
      plates[i] = best
      found[i] = 1
    }
    if (hits > 1) overlapped++
  }
  let land = 0
  let landFound = 0
  for (let i = 0; i < SIZE; i++) {
    if (heights[i] <= 0) continue
    land++
    landFound += found[i]
  }
  // Gaps take the plate of the nearest covered point (breadth-first over the grid).
  let frontier = [...found.keys()].filter((i) => found[i])
  while (frontier.length) {
    const next: number[] = []
    for (const i of frontier) {
      const row = Math.floor(i / WIDTH)
      const col = i % WIDTH
      const around = [
        row * WIDTH + ((col + 1) % WIDTH),
        row * WIDTH + ((col + WIDTH - 1) % WIDTH),
        ...(row > 0 ? [i - WIDTH] : []),
        ...(row < HEIGHT - 1 ? [i + WIDTH] : []),
      ]
      for (const j of around) {
        if (found[j]) continue
        found[j] = 1
        plates[j] = plates[i]
        next.push(j)
      }
    }
    frontier = next
  }
  return { plates, land: landFound / land, overlapped: overlapped / SIZE }
}

/** Share of grid points on the same side of sea level in two maps, by area (cos lat). */
function landAgreement(a: ArrayLike<number>, b: ArrayLike<number>): number {
  let same = 0
  let all = 0
  for (let i = 0; i < SIZE; i++) {
    const w = Math.cos((pointLat(Math.floor(i / WIDTH)) * Math.PI) / 180)
    all += w
    if (a[i] > 0 === b[i] > 0) same += w
  }
  return same / all
}

async function main() {
  const [csvZip, ncZip, rotZip, polyZip] = await Promise.all([
    download(DEM_CSV),
    download(DEM_NC),
    download(`${PLATE_MODEL}/Rotations.zip`),
    download(`${PLATE_MODEL}/StaticPolygons.zip`),
  ])
  const names = mapNames(ncZip)
  const sequences = parseRotationFile(only(rotZip, '.rot').toString('utf8'))
  const model = rotationModel(sequences)
  const polygons = parsePlatePolygons(gunzipSync(only(polyZip, '.gpmlz')).toString('utf8'))
  console.log(`${sequences.length} rotation sequences, ${polygons.length} plate polygons`)

  const maps: { ma: number; name: string; heights: Int16Array }[] = []
  for (const entry of zipEntries(csvZip)) {
    const m = /Map[\d.]+_(\d+)Ma\.csv$/.exec(entry.name)
    if (!m) continue
    const named = names.filter((n) => Math.abs(n.ma - Number(m[1])) < 1)
    if (named.length !== 1) throw new Error(`${named.length} names for the map of ${m[1]} Ma`)
    const { ma, name } = named[0]
    maps.push({ ma, name, heights: readDem(entry.read().toString('utf8'), entry.name) })
  }
  maps.sort((a, b) => a.ma - b.ma)
  if (maps.length !== names.length) throw new Error(`${maps.length} maps but ${names.length} names`)
  if (maps[0].ma !== 0) throw new Error('No map of today')
  console.log(`${maps.length} maps, ${maps[0].ma}–${maps.at(-1)!.ma} Ma`)

  console.log('Rasterizing the plate polygons…')
  const raster = rasterizePolygons(polygons, RASTER_WIDTH, RASTER_HEIGHT)
  const plateIds = [...new Set(polygons.map((p) => p.plate))].sort((a, b) => a - b)
  const plateIndex = new Map(plateIds.map((id, i) => [id, i]))

  await rm(OUT, { recursive: true, force: true })
  await mkdir(join(OUT, 'maps'), { recursive: true })
  const keyMaps: KeyMap[] = []
  for (const map of maps) {
    const { plates, land, overlapped } = assignPlates(
      model,
      polygons,
      raster,
      maps[0].heights,
      plateIndex,
      map.ma,
      map.heights,
    )
    keyMaps.push({ ma: map.ma, heights: map.heights, plates })
    const file = gzipSync(encodeKeyMap(map.heights, plates), { level: 9 })
    await writeFile(join(OUT, 'maps', `${map.ma}.bin.gz`), file)
    console.log(
      `${String(map.ma).padStart(5)} Ma ${map.name.padEnd(36)} land on a plate ${(100 * land).toFixed(1)}%, overlapping ${(100 * overlapped).toFixed(1)}%, ${(file.length / 1024).toFixed(0)} KB`,
    )
  }

  // How well carrying a map along its plates predicts the next: land and sea
  // agreement with the older map, against leaving the younger map where it is.
  let carried = 0
  let still = 0
  for (let k = 0; k + 1 < keyMaps.length; k++) {
    const [a, b] = [keyMaps[k], keyMaps[k + 1]]
    carried += landAgreement(carryMap(model, plateIds, a, b.ma), b.heights)
    still += landAgreement(a.heights, b.heights)
  }
  const pairs = keyMaps.length - 1
  console.log(
    `Land/sea agreement with the next older map: ${((100 * carried) / pairs).toFixed(1)}% carried along the plates, ${((100 * still) / pairs).toFixed(1)}% left in place`,
  )

  const open = (t: number) => (Number.isFinite(t) ? t : null)
  await writeFile(
    join(OUT, 'index.json'),
    JSON.stringify({
      source:
        'Scotese & Wright (2018), PALEOMAP PaleoDEMs, CC BY 4.0; PALEOMAP plate model (Scotese 2016)',
      maps: maps.map((m) => ({ ma: m.ma, name: m.name })),
      plates: plateIds,
      polygons: polygons.map((p) => [p.plate, open(p.begin), open(p.end)]),
      lists: raster.lists,
    }),
  )
  await writeFile(
    join(OUT, 'rotations.json'),
    JSON.stringify(sequences.map((s) => [s.moving, s.fixed, s.poles.flat()])),
  )
  const plateFile = gzipSync(encodePlateRaster(raster), { level: 9 })
  await writeFile(join(OUT, 'plates.bin.gz'), plateFile)
  console.log(
    `Plate raster: ${(plateFile.length / 1024).toFixed(0)} KB, ${raster.lists.length} lists`,
  )
}

await main()
