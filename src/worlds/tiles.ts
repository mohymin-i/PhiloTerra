/**
 * Map tiles for a world, drawn in the browser: Web Mercator tiles (what
 * MapLibre asks for) sampled from the world's rasters. The heights get
 * fractal detail below the grid's ~1° spacing, more of it the further you
 * zoom in, so close up the coasts and mountains don't turn into blurry
 * triangles. Elevation tiles use the Terrarium encoding, so MapLibre can
 * shade relief and tint by height itself.
 */
import type { Noise3 } from './noise'
import { sampleIndex, sampleSmooth } from './raster'

export interface WorldRaster {
  width: number
  height: number
  /** Metres above sea level. */
  elevation: Float32Array
  plate: Uint8Array
  crust: Uint8Array
  /** Crust age, million years (blended; shown for ocean floor). */
  age: Float32Array
  /** The grid's spacing, radians: detail starts below it. */
  spacing: number
  detail: Noise3
  /** Each plate's colour slot (see `plateColorSlots`), so no neighbours share one. */
  plateSlots: Uint8Array
}

export type TileKind = 'dem' | 'plates' | 'age'
export const TILE_SIZE = 256
/** Detail octaves for the panel's figures (about what zoom 9 shows). */
export const PROBE_OCTAVES = 7

/** Latitude of a point `t` (0 top – 1 bottom) down the Web Mercator square. */
export function mercatorLatitude(t: number): number {
  return (Math.atan(Math.sinh(Math.PI * (1 - 2 * t))) * 180) / Math.PI
}

/** Terrarium: height + 32768 m spread over red (×256), green (×1) and blue (×1/256). */
export function encodeTerrarium(metres: number, out: Uint8ClampedArray, offset: number): void {
  const v = Math.max(0, Math.min(65535.99, metres + 32768))
  out[offset] = Math.floor(v / 256)
  out[offset + 1] = Math.floor(v) % 256
  out[offset + 2] = Math.floor((v - Math.floor(v)) * 256)
  out[offset + 3] = 255
}

export function decodeTerrarium(r: number, g: number, b: number): number {
  return r * 256 + g + b / 256 - 32768
}

/** How many detail octaves a pixel this wide (radians) can show: none until it is under half the grid spacing. */
export function detailOctaves(spacing: number, pixel: number): number {
  return Math.max(0, Math.min(9, Math.floor(Math.log2(spacing / (2 * pixel))) + 1))
}

/** Detail octaves of the warp; the first is applied at every zoom, so shapes hold as you zoom. */
const MAX_WARP_OCTAVES = 3

/**
 * Where to read the world's rasters for a point: nudged by noise (domain
 * warping), up to about half a grid cell, so coasts and plate edges wander
 * instead of following the grid's straight triangle edges.
 */
export function warpedPosition(
  r: WorldRaster,
  lat: number,
  lon: number,
  x: number,
  y: number,
  z: number,
  octaves: number,
): [number, number] {
  let amplitude = (r.spacing * 180) / Math.PI / 2
  let f = 1 / r.spacing
  let dLat = 0
  let dLon = 0
  const n = Math.min(MAX_WARP_OCTAVES, 1 + octaves)
  for (let o = 0; o < n; o++) {
    // Two offset copies of the noise give the two directions.
    dLat += amplitude * r.detail(x * f + 17.1, y * f + 3.7, z * f - 9.2)
    dLon += amplitude * r.detail(x * f - 5.3, y * f + 21.4, z * f + 11.9)
    amplitude *= 0.5
    f *= 2
  }
  return [lat + dLat, lon + dLon / Math.max(0.1, Math.cos((lat * Math.PI) / 180))]
}

/**
 * Height at a point: the world's smooth height, read at the warped position,
 * plus fractal detail, rougher on high ground than in lowlands and on the
 * ocean floor.
 */
export function surfaceHeight(
  r: WorldRaster,
  lat: number,
  lon: number,
  x: number,
  y: number,
  z: number,
  octaves: number,
): number {
  const [wLat, wLon] = warpedPosition(r, lat, lon, x, y, z, octaves)
  const base = sampleSmooth(r.elevation, r.width, r.height, wLat, wLon)
  if (!octaves) return base
  let amplitude = base > 0 ? 60 + 0.3 * base : 50
  let f = 1 / r.spacing
  let detail = 0
  for (let o = 0; o < octaves; o++) {
    detail += amplitude * r.detail(x * f, y * f, z * f)
    amplitude *= 0.5
    f *= 2
  }
  return base + detail
}

/** HSL (0–360, 0–1, 0–1) to RGB bytes. */
function hsl(h: number, s: number, l: number): [number, number, number] {
  const a = s * Math.min(l, 1 - l)
  const f = (n: number) => {
    const k = (n + h / 30) % 12
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))))
  }
  return [f(0), f(8), f(4)]
}

/** Hues for plates, in order of use: the first few are the most distinct. */
const PLATE_HUES = [210, 30, 130, 290, 0, 175, 55, 250, 100, 330]

/** A plate colour slot's colour, lighter where the plate carries a continent. */
export function plateColor(slot: number, continental: boolean): [number, number, number] {
  return hsl(PLATE_HUES[slot % PLATE_HUES.length], 0.5, continental ? 0.68 : 0.42)
}

/**
 * A colour slot per plate that none of its neighbours has (greedy, largest
 * plates first, so the big ones get the most distinct hues). A plate keeps
 * its slot from `previous` (the last frame) when it still can, so colours
 * don't jump around as the history plays.
 */
export function plateColorSlots(
  offsets: Uint32Array,
  neighbors: Uint32Array,
  plate: Uint8Array,
  count: number,
  previous?: Uint8Array,
): Uint8Array {
  const touching = Array.from({ length: count }, () => new Set<number>())
  const area = new Array<number>(count).fill(0)
  for (let i = 0; i < plate.length; i++) {
    area[plate[i]]++
    for (let k = offsets[i]; k < offsets[i + 1]; k++) {
      const other = plate[neighbors[k]]
      if (other !== plate[i]) touching[plate[i]].add(other)
    }
  }
  const slots = new Uint8Array(count).fill(255)
  const order = [...Array(count).keys()].sort((a, b) => area[b] - area[a])
  for (const p of order) {
    const used = new Set([...touching[p]].map((q) => slots[q]))
    const kept = previous?.[p]
    let slot = 0
    if (kept !== undefined && kept !== 255 && !used.has(kept)) slot = kept
    else while (used.has(slot)) slot++
    slots[p] = slot
  }
  return slots
}

/** Ocean floor by age: light where it is young (at ridges), dark where it is old. */
const AGE_STOPS: [number, [number, number, number]][] = [
  [0, [254, 230, 206]],
  [40, [253, 174, 107]],
  [100, [230, 85, 13]],
  [200, [127, 39, 4]],
]
const LAND_GREY: [number, number, number] = [150, 154, 160]

function ageColor(age: number): [number, number, number] {
  if (age >= AGE_STOPS[AGE_STOPS.length - 1][0]) return AGE_STOPS[AGE_STOPS.length - 1][1]
  for (let i = 1; i < AGE_STOPS.length; i++) {
    const [a1, c1] = AGE_STOPS[i]
    if (age <= a1) {
      const [a0, c0] = AGE_STOPS[i - 1]
      const t = (age - a0) / (a1 - a0)
      return [0, 1, 2].map((k) => Math.round(c0[k] + t * (c1[k] - c0[k]))) as [
        number,
        number,
        number,
      ]
    }
  }
  return AGE_STOPS[0][1]
}

/** RGBA pixels of one tile. */
export function renderTile(
  r: WorldRaster,
  kind: TileKind,
  z: number,
  x: number,
  y: number,
  size = TILE_SIZE,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(size * size * 4)
  const scale = 2 ** z
  const lonOf = new Float64Array(size)
  const cosLon = new Float64Array(size)
  const sinLon = new Float64Array(size)
  for (let px = 0; px < size; px++) {
    lonOf[px] = ((x + (px + 0.5) / size) / scale) * 360 - 180
    cosLon[px] = Math.cos((lonOf[px] * Math.PI) / 180)
    sinLon[px] = Math.sin((lonOf[px] * Math.PI) / 180)
  }
  // One pixel, in degrees of longitude: plate edges are drawn about this wide at any zoom.
  const pixelDeg = 360 / (size * scale)
  for (let py = 0; py < size; py++) {
    const lat = mercatorLatitude((y + (py + 0.5) / size) / scale)
    const phi = (lat * Math.PI) / 180
    const cosLat = Math.cos(phi)
    const sz = Math.sin(phi)
    const octaves = detailOctaves(r.spacing, ((2 * Math.PI) / (size * scale)) * cosLat)
    for (let px = 0; px < size; px++) {
      const o = 4 * (py * size + px)
      const lon = lonOf[px]
      if (kind === 'dem') {
        const h = surfaceHeight(r, lat, lon, cosLat * cosLon[px], cosLat * sinLon[px], sz, octaves)
        encodeTerrarium(h, out, o)
        continue
      }
      const [wLat, wLon] = warpedPosition(
        r,
        lat,
        lon,
        cosLat * cosLon[px],
        cosLat * sinLon[px],
        sz,
        octaves,
      )
      const s = sampleIndex(r.width, r.height, wLat, wLon)
      if (kind === 'age') {
        const [red, green, blue] =
          r.crust[s] === 1
            ? LAND_GREY
            : ageColor(sampleSmooth(r.age, r.width, r.height, wLat, wLon))
        out[o] = red
        out[o + 1] = green
        out[o + 2] = blue
        out[o + 3] = 255
        continue
      }
      const p = r.plate[s]
      const edge =
        r.plate[sampleIndex(r.width, r.height, wLat, wLon + 1.5 * pixelDeg)] !== p ||
        r.plate[sampleIndex(r.width, r.height, wLat - 1.5 * pixelDeg * cosLat, wLon)] !== p
      const [red, green, blue] = edge ? [40, 40, 48] : plateColor(r.plateSlots[p], r.crust[s] === 1)
      out[o] = red
      out[o + 1] = green
      out[o + 2] = blue
      out[o + 3] = 255
    }
  }
  return out
}
