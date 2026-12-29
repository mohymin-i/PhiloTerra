/** What the panel shows about one spot on a world, at one moment of its history. */
import { mod } from '../lib/math'
import { currentAt, currentKind, SLACK, type CurrentKind, type Currents } from './currents'
import { latLonToVector, nearestCell, type Grid } from './grid'
import type { Frame } from './history'
import { koppen, type Zone } from './biomes'
import type { Climate } from './climate'
import type { Hydrology } from './hydrology'
import { landformAt, type Landform } from './landforms'
import { regionNear, type FrameRegions, type Region } from './regions'
import { rockName } from './rocks'
import { BOUNDARY, CRUST, plateVelocity } from './tectonics'
import { PROBE_OCTAVES, surfaceHeight, type WorldRaster } from './tiles'

export type BoundaryName = 'convergent' | 'divergent' | 'transform'

export interface Probe {
  /** Metres above (+) or below (−) sea level. */
  elevation: number
  crust: 'continental' | 'oceanic'
  thicknessKm: number
  /** What rock it is, and how readily it wears away. */
  rock: string
  ageMyr: number
  /** 0-based plate number, and how many there are. */
  plate: number
  plateCount: number
  /** How fast and which way the ground moves with its plate. */
  speedCmPerYear: number
  /** Degrees clockwise from north. */
  heading: number
  /** The plate boundary at or next to this spot, if any. */
  boundary: BoundaryName | null
  /** What kind of place it is, and the plates that made it so. */
  landform: Landform
  /** Volcanoes built on the crust here, m. */
  volcanicM: number
  /** The named places it lies in, as on the map. */
  place: SpotPlace
  /** This spot's height in each frame so far (metres), and when (million years ago). */
  through: { ma: number[]; elevation: number[] }
  /** Its climate at the moment shown, if one was worked out. */
  climate?: SpotClimate
}

/**
 * On land, its landmass and range (or, on an island too small to name,
 * the sea around it); at sea, its ocean or sea.
 */
export interface SpotPlace {
  land?: Region
  range?: Region
  water?: Region
}

export interface SpotClimate {
  /** Monthly temperatures, °C, January first. */
  monthly: number[]
  /** Monthly rain and snow, mm, January first, and the year's. */
  monthlyRain: number[]
  rainMm: number
  zone: Zone
  ice: boolean
  /** Where the prevailing wind blows from, degrees clockwise from north. */
  windFrom: number
  /**
   * At sea, the ocean current: which way it flows (degrees clockwise from
   * north), whether it is warm or cold, and whether it is barely moving.
   * Absent on land, and on a tidally locked world, which has none.
   */
  current?: { towards: number; kind: CurrentKind; slack: boolean }
  regime: Climate['regime']
  /** Where its water goes (on land). */
  water?: SpotWater
}

export interface SpotWater {
  /** Rain that runs off rather than evaporating again, mm a year. */
  runoffMm: number
  /** Water flowing out of this spot, m³/s (its river, if it has one). */
  flow: number
  lake: 'fresh' | 'salt' | null
  /** Where the water ends up: the sea, a salt lake, or sinking into a dry basin. */
  endsIn: 'sea' | 'salt lake' | 'dry basin'
}

const BOUNDARY_NAMES: Record<number, BoundaryName> = {
  [BOUNDARY.convergent]: 'convergent',
  [BOUNDARY.divergent]: 'divergent',
  [BOUNDARY.transform]: 'transform',
}

export function probe(
  frames: Frame[],
  index: number,
  grid: Grid,
  radiusKm: number,
  raster: WorldRaster,
  lat: number,
  lon: number,
  climate?: Climate,
  water?: Hydrology,
  regions?: FrameRegions,
  /** The ocean currents, asked for only at sea (they take a moment to work out the first time). */
  currents?: () => Currents | null,
  /** Whether plants cover the land. */
  life = true,
): Probe {
  const frame = frames[index]
  const [x, y, z] = latLonToVector(lat, lon)
  const cell = nearestCell(grid, x, y, z)
  const plate = frame.plate[cell]

  // Split the plate's motion into east and north components here.
  const [vx, vy, vz] = plateVelocity(frame.plates[plate], x, y, z, radiusKm)
  const phi = (lat * Math.PI) / 180
  const lambda = (lon * Math.PI) / 180
  const east = -Math.sin(lambda) * vx + Math.cos(lambda) * vy
  const north =
    -Math.sin(phi) * Math.cos(lambda) * vx -
    Math.sin(phi) * Math.sin(lambda) * vy +
    Math.cos(phi) * vz

  let boundary: number = frame.boundary[cell]
  for (let k = grid.offsets[cell]; !boundary && k < grid.offsets[cell + 1]; k++) {
    boundary = frame.boundary[grid.neighbors[k]]
  }

  // The height drawn on the map at this very spot, which can differ from
  // its cell's by a coast.
  const elevation = surfaceHeight(raster, lat, lon, x, y, z, PROBE_OCTAVES)
  const sea = currents && elevation <= 0 ? currents() : null
  return {
    elevation,
    crust: frame.crust[cell] === CRUST.continental ? 'continental' : 'oceanic',
    thicknessKm: frame.thicknessKm[cell],
    rock: rockName(frame.rock[cell] / 100),
    ageMyr: frame.ageMyr[cell],
    plate,
    plateCount: new Set(frame.plate).size,
    // 1 km per million years is 0.1 cm per year.
    speedCmPerYear: Math.hypot(east, north) * 0.1,
    heading: mod((Math.atan2(east, north) * 180) / Math.PI, 360),
    boundary: BOUNDARY_NAMES[boundary] ?? null,
    landform: landformAt(frame, grid, cell, radiusKm, elevation),
    volcanicM: frame.volcanic[cell] * 100,
    place: regions ? spotPlace(regions, grid, cell, elevation) : {},
    through: {
      ma: frames.map((f) => f.ma),
      elevation: frames.map((f) => f.elevation[cell]),
    },
    climate: climate && {
      ...spotClimate(climate, cell, grid.count, frame.elevation, life, water),
      current: sea ? spotCurrent(sea, x, y, z, lat) : undefined,
    },
  }
}

function spotCurrent(
  currents: Currents,
  x: number,
  y: number,
  z: number,
  lat: number,
): SpotClimate['current'] {
  const flow = currentAt(currents, x, y, z)
  if (!flow) return undefined
  const [east, north] = flow
  return {
    towards: mod((Math.atan2(east, north) * 180) / Math.PI, 360),
    kind: currentKind(east, north, lat),
    slack: Math.hypot(east, north) < SLACK,
  }
}

/** Its places, going by the spot's own height, which can differ from its cell's by a coast. */
function spotPlace(regions: FrameRegions, grid: Grid, cell: number, height: number): SpotPlace {
  if (height <= 0) return { water: regionNear(regions, grid, 'water', cell) }
  const land = regionNear(regions, grid, 'land', cell)
  if (!land) return { water: regionNear(regions, grid, 'water', cell) }
  const range = regions.member.range[cell]
  return { land, range: range ? regions.range[range - 1] : undefined }
}

function spotClimate(
  climate: Climate,
  cell: number,
  count: number,
  elevation: Int16Array,
  life: boolean,
  water?: Hydrology,
): SpotClimate {
  const monthly = Array.from({ length: 12 }, (_, m) => climate.monthly[m * count + cell])
  const monthlyRain = Array.from({ length: 12 }, (_, m) => climate.monthlyRain[m * count + cell])
  const east = climate.windEast[cell]
  const north = climate.windNorth[cell]
  return {
    monthly,
    monthlyRain,
    rainMm: climate.rain[cell],
    zone: koppen(monthly, monthlyRain, life),
    ice: climate.ice[cell] === 1,
    windFrom: mod((Math.atan2(-east, -north) * 180) / Math.PI, 360),
    regime: climate.regime,
    water: water && elevation[cell] > 0 ? spotWater(water, cell, elevation) : undefined,
  }
}

function spotWater(water: Hydrology, cell: number, elevation: Int16Array): SpotWater {
  // Follow the water down to where it stops.
  let c = cell
  for (let steps = 0; steps < elevation.length; steps++) {
    const d = water.downstream[c]
    if (d < 0 || elevation[d] <= 0) break
    c = water.downstream[c]
  }
  const d = water.downstream[c]
  return {
    runoffMm: water.runoff[cell],
    flow: water.discharge[cell],
    lake: water.lake[cell] === 1 ? 'fresh' : water.lake[cell] === 2 ? 'salt' : null,
    endsIn: d >= 0 ? 'sea' : water.lake[c] === 2 ? 'salt lake' : 'dry basin',
  }
}
