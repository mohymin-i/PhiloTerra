/**
 * Ancient maps of the Earth's surface, from known maps at fixed times.
 *
 * The known maps are Scotese & Wright's (2018) PALEOMAP PaleoDEMs: the
 * height of the land and depth of the sea every 5 million years back to
 * 540 Ma, made from the rocks and fossils of each time (where the seas
 * laid down limestone, where rivers left sandstone, where mountains stood)
 * placed on Scotese's PALEOMAP plate model. Each is a 1° grid of points,
 * lon −180…179 and lat 90…−90, with the plate each point rides on (from the
 * same plate model's polygons, found by the build).
 *
 * Between two known maps nothing is invented: each map is carried along
 * its plates' motions to the moment shown (the PALEOMAP rotations, `rotations.ts`),
 * and the two are blended by how near each is in time. So a continent
 * moves smoothly from one map to the next instead of fading out in one
 * place and in at another, and a sea that floods or drains between them
 * rises or falls gradually.
 *
 * Pure and shared by the build and the app (no imports from the app).
 */
import {
  inverse,
  multiply,
  toMatrix,
  totalRotation,
  type Quat,
  type RotationModel,
} from './rotations.ts'

export const WIDTH = 360
export const HEIGHT = 181
export const SIZE = WIDTH * HEIGHT

/** A known map: heights (m, relative to the sea level of its time) and plate per grid point. */
export interface KeyMap {
  ma: number
  heights: Int16Array
  /** Index into the plate id list (`plateIds`) of each point's plate. */
  plates: Uint16Array
}

const RAD = Math.PI / 180

export const pointLat = (row: number) => 90 - row
export const pointLon = (col: number) => col - 180

/** A map file: the heights (Int16) then the plate indexes (Uint16), little-endian. */
export function encodeKeyMap(heights: Int16Array, plates: Uint16Array): Uint8Array {
  const out = new Uint8Array(SIZE * 4)
  const view = new DataView(out.buffer)
  for (let i = 0; i < SIZE; i++) {
    view.setInt16(2 * i, heights[i], true)
    view.setUint16(2 * SIZE + 2 * i, plates[i], true)
  }
  return out
}

export function decodeKeyMap(ma: number, bytes: ArrayBuffer): KeyMap {
  if (bytes.byteLength !== SIZE * 4) {
    throw new Error(`A deep-time map has ${bytes.byteLength} bytes, not ${SIZE * 4}`)
  }
  const view = new DataView(bytes)
  const heights = new Int16Array(SIZE)
  const plates = new Uint16Array(SIZE)
  for (let i = 0; i < SIZE; i++) {
    heights[i] = view.getInt16(2 * i, true)
    plates[i] = view.getUint16(2 * SIZE + 2 * i, true)
  }
  return { ma, heights, plates }
}

/** Unit vectors of the grid points, worked out once. */
let unitVectors: Float64Array | null = null
function gridVectors(): Float64Array {
  if (unitVectors) return unitVectors
  const v = new Float64Array(3 * SIZE)
  for (let row = 0; row < HEIGHT; row++) {
    const phi = pointLat(row) * RAD
    for (let col = 0; col < WIDTH; col++) {
      const lambda = pointLon(col) * RAD
      const k = 3 * (row * WIDTH + col)
      v[k] = Math.cos(phi) * Math.cos(lambda)
      v[k + 1] = Math.cos(phi) * Math.sin(lambda)
      v[k + 2] = Math.sin(phi)
    }
  }
  unitVectors = v
  return v
}

/** Rotations taking each plate from its position at `from` to its position at `to`. */
function stageMatrices(
  model: RotationModel,
  plateIds: readonly number[],
  from: number,
  to: number,
): Float64Array[] {
  const fromCache = new Map<number, Quat>()
  const toCache = new Map<number, Quat>()
  return plateIds.map((plate) => {
    const a = totalRotation(model, plate, from, fromCache)
    // Back to the present, then on to `to`.
    return toMatrix(multiply(totalRotation(model, plate, to, toCache), inverse(a)))
  })
}

/**
 * Adds a known map, carried to `ma` along its plates, into running sums:
 * each point's height is spread over the four grid points around where it
 * lands, by how near it lands to each (`weight` scales the whole map).
 */
function splat(
  map: KeyMap,
  matrices: Float64Array[],
  weight: number,
  sum: Float64Array,
  total: Float64Array,
): void {
  const v = gridVectors()
  for (let i = 0; i < SIZE; i++) {
    const m = matrices[map.plates[i]]
    const x = v[3 * i]
    const y = v[3 * i + 1]
    const z = v[3 * i + 2]
    const rx = m[0] * x + m[1] * y + m[2] * z
    const ry = m[3] * x + m[4] * y + m[5] * z
    const rz = m[6] * x + m[7] * y + m[8] * z
    const lat = Math.asin(Math.max(-1, Math.min(1, rz))) / RAD
    const lon = Math.atan2(ry, rx) / RAD
    const fr = 90 - lat
    const fc = lon + 180
    const r0 = Math.min(HEIGHT - 2, Math.floor(fr))
    const c0 = Math.floor(fc)
    const tr = fr - r0
    const tc = fc - c0
    const ca = ((c0 % WIDTH) + WIDTH) % WIDTH
    const cb = (ca + 1) % WIDTH
    const h = map.heights[i]
    const w00 = weight * (1 - tr) * (1 - tc)
    const w01 = weight * (1 - tr) * tc
    const w10 = weight * tr * (1 - tc)
    const w11 = weight * tr * tc
    const top = r0 * WIDTH
    const bottom = top + WIDTH
    sum[top + ca] += w00 * h
    total[top + ca] += w00
    sum[top + cb] += w01 * h
    total[top + cb] += w01
    sum[bottom + ca] += w10 * h
    total[bottom + ca] += w10
    sum[bottom + cb] += w11 * h
    total[bottom + cb] += w11
  }
}

/** Below this much weight a grid point counts as uncovered by a carried map. */
const MIN_COVER = 0.05

/**
 * The surface at `ma`, between the known maps `younger` and `older`
 * (younger.ma ≤ ma ≤ older.ma): both carried along their plates to `ma`
 * and blended by nearness in time. Where plates have pulled apart and
 * neither carried map reaches (new ocean floor), the two maps are blended
 * where they lie.
 */
export function mapAt(
  model: RotationModel,
  plateIds: readonly number[],
  younger: KeyMap,
  older: KeyMap,
  ma: number,
): Float32Array {
  const out = new Float32Array(SIZE)
  const span = older.ma - younger.ma
  const f = span > 0 ? Math.min(1, Math.max(0, (ma - younger.ma) / span)) : 0
  const sum = new Float64Array(SIZE)
  const total = new Float64Array(SIZE)
  if (f < 1) splat(younger, stageMatrices(model, plateIds, younger.ma, ma), 1 - f, sum, total)
  if (f > 0) splat(older, stageMatrices(model, plateIds, older.ma, ma), f, sum, total)
  for (let i = 0; i < SIZE; i++) {
    out[i] =
      total[i] >= MIN_COVER
        ? sum[i] / total[i]
        : (1 - f) * younger.heights[i] + f * older.heights[i]
  }
  return out
}

/** One known map carried along its plates to `ma`, alone (left where it is where it doesn't reach). */
export function carryMap(
  model: RotationModel,
  plateIds: readonly number[],
  map: KeyMap,
  ma: number,
): Float32Array {
  const sum = new Float64Array(SIZE)
  const total = new Float64Array(SIZE)
  splat(map, stageMatrices(model, plateIds, map.ma, ma), 1, sum, total)
  const out = new Float32Array(SIZE)
  for (let i = 0; i < SIZE; i++) out[i] = total[i] >= MIN_COVER ? sum[i] / total[i] : map.heights[i]
  return out
}

/** Bilinear sample of a map at a latitude and longitude (degrees). */
export function sampleMap(map: ArrayLike<number>, lat: number, lon: number): number {
  const fr = Math.min(HEIGHT - 1, Math.max(0, 90 - lat))
  const fc = (((lon + 180) % 360) + 360) % 360
  const r0 = Math.min(HEIGHT - 2, Math.floor(fr))
  const c0 = Math.floor(fc) % WIDTH
  const c1 = (c0 + 1) % WIDTH
  const tr = fr - r0
  const tc = fc - Math.floor(fc)
  const a = map[r0 * WIDTH + c0] * (1 - tc) + map[r0 * WIDTH + c1] * tc
  const b = map[(r0 + 1) * WIDTH + c0] * (1 - tc) + map[(r0 + 1) * WIDTH + c1] * tc
  return a * (1 - tr) + b * tr
}

/** The two known maps around `ma` (the same one twice on a map's own time, or past either end). */
export function bracket(times: readonly number[], ma: number): [number, number] {
  if (ma <= times[0]) return [0, 0]
  for (let i = 1; i < times.length; i++) {
    if (ma === times[i]) return [i, i]
    if (ma < times[i]) return [i - 1, i]
  }
  return [times.length - 1, times.length - 1]
}
