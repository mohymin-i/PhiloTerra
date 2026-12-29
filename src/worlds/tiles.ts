/**
 * Map tiles for a world, drawn in the browser: Web Mercator tiles (what
 * MapLibre asks for) sampled from the world's rasters. The heights get
 * fractal detail below the grid's ~1° spacing, more of it the further you
 * zoom in, so close up the coasts and mountains don't turn into blurry
 * triangles. Elevation tiles use the Terrarium encoding, so MapLibre can
 * shade relief and tint by height itself.
 */
import type { Noise3 } from './noise'
import { bareGround, KOPPEN_COLORS, SURFACE_COLORS, ZONE_CODES } from './biomes'
import { roundShores, shoreRoughness } from './coasts'
import type { Grid } from './grid'
import type { Frame } from './history'
import {
  rasterizeNearest,
  rasterizeSmooth,
  sampleIndex,
  sampleSmooth,
  type RasterPlan,
} from './raster'
import { hardness } from './rocks'
import { encodeTerrarium, mercatorLatitude } from '../map/terrarium'

export interface WorldRaster {
  width: number
  height: number
  /** Metres above sea level. */
  elevation: Float32Array
  plate: Uint8Array
  crust: Uint8Array
  /** Crust age, million years (blended; shown for ocean floor). */
  age: Float32Array
  /** How ragged the coast is, 0 (smooth) to 1 (fjords), and how hard the rock is, 0–1 (coasts.ts, rocks.ts). */
  rough: Float32Array
  hard: Float32Array
  /** The rock's lithology factor × 100, as in the frame (0 on ocean floor). */
  rock: Uint8Array
  /** The grid's spacing, radians: detail starts below it. */
  spacing: number
  detail: Noise3
  /** Each plate's colour slot (see `plateColorSlots`), so no neighbours share one. */
  plateSlots: Uint8Array
  /** The climate for the moment shown, for the climate maps (rasterised). */
  climate?: ClimateRaster
}

export interface ClimateRaster {
  /** Yearly mean temperature, °C, and precipitation, mm. */
  annual: Float32Array
  rain: Float32Array
  /** Köppen zone (index into ZONE_CODES) and year-round ice, per sample. */
  zone: Uint8Array
  ice: Uint8Array
  /** Lakes: their surface, m (NaN: none), and 1 fresh, 2 salt (see hydrology.ts). */
  lakeLevel: Float32Array
  lake: Uint8Array
  /** Whether plants cover the ground, or it is bare rock. */
  life: boolean
}

/** A frame of a world's history as rasters, ready to draw. */
export function worldRaster(
  plan: RasterPlan,
  grid: Grid,
  frame: Pick<Frame, 'elevation' | 'plate' | 'crust' | 'ageMyr' | 'rock'>,
  detail: Noise3,
  plateSlots: Uint8Array,
): WorldRaster {
  const { width, height } = plan
  const rock = Float32Array.from(frame.rock, (v) => v / 100)
  const rough = rasterizeSmooth(plan, shoreRoughness(grid, frame.elevation, rock))
  const elevation = rasterizeSmooth(plan, frame.elevation)
  return {
    width,
    height,
    elevation: roundShores(elevation, rough, width, height, grid.spacing),
    plate: rasterizeNearest(plan, frame.plate),
    crust: rasterizeNearest(plan, frame.crust),
    age: rasterizeSmooth(plan, frame.ageMyr),
    rough,
    // Ocean floor and its volcanoes: basalt.
    hard: rasterizeSmooth(
      plan,
      rock.map((v) => hardness(v || 1)),
    ),
    rock: rasterizeNearest(plan, frame.rock),
    spacing: grid.spacing,
    detail,
    plateSlots,
  }
}

export type TileKind = 'dem' | 'plates' | 'age' | 'surface' | 'temperature' | 'rain' | 'zones'

/** The tile kinds drawn from a climate. */
export const CLIMATE_KINDS: readonly TileKind[] = ['surface', 'temperature', 'rain', 'zones']
export const TILE_SIZE = 256
/** Detail octaves for the panel's figures (about what zoom 9 shows). */
export const PROBE_OCTAVES = 7

/** How many detail octaves a pixel this wide (radians) can show: none until it is under half the grid spacing. */
export function detailOctaves(spacing: number, pixel: number): number {
  return Math.max(0, Math.min(9, Math.floor(Math.log2(spacing / (2 * pixel))) + 1))
}

/** Detail octaves of the warp; the first is applied at every zoom, so shapes hold as you zoom. */
const MAX_WARP_OCTAVES = 3
/** Ragged coasts go on wandering in finer steps, as fjords and skerries do. */
const MAX_SHORE_OCTAVES = 5
/**
 * How much of each octave's wander the smoothest and the most ragged coast
 * take (tuned, so coasts spread between the two as Earth's do: see
 * coasts.test.ts).
 */
const SMOOTH_WANDER = [0.35, 0.06, 0, 0, 0]
const RAGGED_WANDER = [1.7, 3, 3.6, 3.2, 2.6]

/** Where to read the world's rasters for a point, in degrees. */
interface Position {
  /** For what covers the ground and the plates, whose edges wander the same everywhere. */
  lat: number
  lon: number
  /** For heights, and so coasts. */
  shoreLat: number
  shoreLon: number
}

/**
 * Where to read the world's rasters for a point: nudged by noise (domain
 * warping), up to about half a grid cell, so coasts and plate edges wander
 * instead of following the grid's straight triangle edges. Heights wander
 * as far as the coast there is ragged.
 */
function warpedPosition(
  r: WorldRaster,
  lat: number,
  lon: number,
  x: number,
  y: number,
  z: number,
  octaves: number,
): Position {
  const rough = sampleSmooth(r.rough, r.width, r.height, lat, lon)
  let amplitude = (r.spacing * 180) / Math.PI / 2
  let f = 1 / r.spacing
  let dLat = 0
  let dLon = 0
  let shoreLat = 0
  let shoreLon = 0
  const n = Math.min(rough > 0.4 ? MAX_SHORE_OCTAVES : MAX_WARP_OCTAVES, 1 + octaves)
  for (let o = 0; o < n; o++) {
    // Two offset copies of the noise give the two directions.
    const toLat = amplitude * r.detail(x * f + 17.1, y * f + 3.7, z * f - 9.2)
    const toLon = amplitude * r.detail(x * f - 5.3, y * f + 21.4, z * f + 11.9)
    if (o < MAX_WARP_OCTAVES) {
      dLat += toLat
      dLon += toLon
    }
    // (Finer steps start from nothing at 0.4, so there is no seam there.)
    const share = o < MAX_WARP_OCTAVES ? rough ** 2 : (rough - 0.4) / 0.6
    const wander = SMOOTH_WANDER[o] + share * (RAGGED_WANDER[o] - SMOOTH_WANDER[o])
    shoreLat += wander * toLat
    shoreLon += wander * toLon
    amplitude *= 0.5
    f *= 2
  }
  const narrow = Math.max(0.1, Math.cos((lat * Math.PI) / 180))
  return {
    lat: lat + dLat,
    lon: lon + dLon / narrow,
    shoreLat: lat + shoreLat,
    shoreLon: lon + shoreLon / narrow,
  }
}

/**
 * Height at a point: the world's smooth height, read at the warped position,
 * plus fractal detail, rougher on high ground than in lowlands and on the
 * ocean floor, and on hard rock than on soft (`detailedHeight`).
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
  return detailedHeight(r, warpedPosition(r, lat, lon, x, y, z, octaves), x, y, z, octaves)
}

/** Heights over which rivers' valleys come to shape the relief, m: from lowlands to mountains. */
const VALLEYS_FROM = 200
const VALLEYS_FULL = 1000

/**
 * `surfaceHeight` for a point whose warped position is known. The detail is
 * worn as land is: on high ground it is cut by valleys (the creases of the
 * noise's absolute value, a usual stand-in for river valleys), hard rock
 * keeps bolder relief than soft, and ground that stands up a little at one
 * scale is rougher at the next, as resistant beds are, while the hollows
 * between fill and smooth over.
 */
function detailedHeight(
  r: WorldRaster,
  at: Position,
  x: number,
  y: number,
  z: number,
  octaves: number,
): number {
  const base = sampleSmooth(r.elevation, r.width, r.height, at.shoreLat, at.shoreLon)
  if (!octaves) return base
  const hard = sampleSmooth(r.hard, r.width, r.height, at.shoreLat, at.shoreLon)
  const valleys = Math.max(0, Math.min(1, (base - VALLEYS_FROM) / (VALLEYS_FULL - VALLEYS_FROM)))
  // Near sea level the relief shrinks with the height (low plains are
  // nearly flat, like the Amazon's), so detail never sinks land more than
  // ~12 m up below the sea, or raises shallow shelves out of it: the
  // octaves together stay under 4 + 2/3 of the height.
  let amplitude = Math.min(
    (0.6 + 0.7 * hard) * (base > 0 ? 60 + 0.3 * base : 50),
    2 + Math.abs(base) / 3,
  )
  let f = 1 / r.spacing
  let detail = 0
  for (let o = 0; o < octaves; o++) {
    const n = r.detail(x * f, y * f, z * f)
    // 2.2 |n| − 0.75 averages about nothing, as n does.
    const v = n + valleys * (2.2 * Math.abs(n) - 0.75 - n)
    detail += amplitude * v
    amplitude *= base > 0 ? 0.5 * Math.min(1, 0.75 + 0.5 * v) : 0.5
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

/** A colour from RGB stops (sorted by value), clamped at the ends. */
function ramp(stops: [number, [number, number, number]][], v: number): [number, number, number] {
  if (v <= stops[0][0]) return stops[0][1]
  for (let i = 1; i < stops.length; i++) {
    const [v1, c1] = stops[i]
    if (v <= v1) {
      const [v0, c0] = stops[i - 1]
      const t = (v - v0) / (v1 - v0)
      return [0, 1, 2].map((k) => Math.round(c0[k] + t * (c1[k] - c0[k]))) as [
        number,
        number,
        number,
      ]
    }
  }
  return stops[stops.length - 1][1]
}

/** Yearly mean temperature, °C: ColorBrewer's RdYlBu, cold blue to hot red. */
const TEMPERATURE_STOPS: [number, [number, number, number]][] = [
  [-40, [49, 54, 149]],
  [-20, [69, 117, 180]],
  [0, [224, 243, 248]],
  [15, [254, 224, 144]],
  [25, [244, 109, 67]],
  [35, [165, 0, 38]],
]
/** Yearly precipitation, mm: ColorBrewer's YlGnBu, dry pale to wet blue. */
const RAIN_STOPS: [number, [number, number, number]][] = [
  [0, [255, 255, 217]],
  [250, [237, 248, 177]],
  [500, [199, 233, 180]],
  [1000, [127, 205, 187]],
  [2000, [65, 182, 196]],
  [3000, [29, 145, 192]],
  [4500, [34, 94, 168]],
]
/** Open sea in the Surface map, by depth (m below sea level), and sea ice. */
const SEA_STOPS: [number, [number, number, number]][] = [
  [0, [96, 160, 205]],
  [200, [62, 128, 185]],
  [3000, [28, 74, 128]],
  [6000, [12, 36, 72]],
]
const SEA_ICE: [number, number, number] = [228, 236, 243]
const ZONE_SEA: [number, number, number] = [44, 62, 88]
/** Lakes: fresh like shallow sea, salt paler and greener (brine and salt flats). */
const FRESH_LAKE = SEA_STOPS[0][1]
const SALT_LAKE: [number, number, number] = [150, 200, 210]

function climateColor(
  r: WorldRaster,
  kind: TileKind,
  s: number,
  height: number,
  lat: number,
  lon: number,
): [number, number, number] {
  const climate = r.climate!
  if (kind === 'temperature') {
    return ramp(TEMPERATURE_STOPS, sampleSmooth(climate.annual, r.width, r.height, lat, lon))
  }
  if (kind === 'rain')
    return ramp(RAIN_STOPS, sampleSmooth(climate.rain, r.width, r.height, lat, lon))
  const code = ZONE_CODES[climate.zone[s]]
  // A lake covers the ground below its surface (so its shore follows the
  // detail), frozen over where the ground is icy all year.
  if (climate.lake[s] && height < climate.lakeLevel[s]) {
    if (climate.ice[s]) return SEA_ICE
    if (kind === 'zones') return ZONE_SEA
    return climate.lake[s] === 2 ? SALT_LAKE : FRESH_LAKE
  }
  if (height <= 0) {
    if (climate.ice[s]) return SEA_ICE
    return kind === 'zones' ? ZONE_SEA : ramp(SEA_STOPS, -height)
  }
  if (kind === 'zones') return KOPPEN_COLORS[code]
  if (climate.ice[s] || code === 'EF') return SURFACE_COLORS.EF
  if (climate.life) return SURFACE_COLORS[code]
  return bareGround(r.rock[s] / 100, sampleSmooth(climate.rain, r.width, r.height, lat, lon))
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
      const sx = cosLat * cosLon[px]
      const sy = cosLat * sinLon[px]
      const at = warpedPosition(r, lat, lonOf[px], sx, sy, sz, octaves)
      if (kind === 'dem') {
        encodeTerrarium(detailedHeight(r, at, sx, sy, sz, octaves), out, o)
        continue
      }
      const { lat: wLat, lon: wLon } = at
      const s = sampleIndex(r.width, r.height, wLat, wLon)
      if (r.climate && CLIMATE_KINDS.includes(kind)) {
        const height = detailedHeight(r, at, sx, sy, sz, octaves)
        const [red, green, blue] = climateColor(r, kind, s, height, wLat, wLon)
        out[o] = red
        out[o + 1] = green
        out[o + 2] = blue
        out[o + 3] = 255
        continue
      }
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
