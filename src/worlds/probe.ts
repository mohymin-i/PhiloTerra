/** What the panel shows about one spot on a world, at one moment of its history. */
import { mod } from '../lib/math'
import { latLonToVector, nearestCell, type Grid } from './grid'
import type { Frame } from './history'
import { koppen, type Zone } from './biomes'
import type { Climate } from './climate'
import { BOUNDARY, CRUST, plateVelocity } from './tectonics'
import { PROBE_OCTAVES, surfaceHeight, type WorldRaster } from './tiles'

export type BoundaryName = 'convergent' | 'divergent' | 'transform'

export interface Probe {
  /** Metres above (+) or below (−) sea level. */
  elevation: number
  crust: 'continental' | 'oceanic'
  thicknessKm: number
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
  /** This spot's height in each frame so far (metres), and when (million years ago). */
  through: { ma: number[]; elevation: number[] }
  /** Its climate at the moment shown, if one was worked out. */
  climate?: SpotClimate
}

export interface SpotClimate {
  /** Monthly temperatures, °C, January first. */
  monthly: number[]
  rainMm: number
  zone: Zone
  ice: boolean
  /** Where the prevailing wind blows from, degrees clockwise from north. */
  windFrom: number
  regime: Climate['regime']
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

  return {
    elevation: surfaceHeight(raster, lat, lon, x, y, z, PROBE_OCTAVES),
    crust: frame.crust[cell] === CRUST.continental ? 'continental' : 'oceanic',
    thicknessKm: frame.thicknessKm[cell],
    ageMyr: frame.ageMyr[cell],
    plate,
    plateCount: new Set(frame.plate).size,
    // 1 km per million years is 0.1 cm per year.
    speedCmPerYear: Math.hypot(east, north) * 0.1,
    heading: mod((Math.atan2(east, north) * 180) / Math.PI, 360),
    boundary: BOUNDARY_NAMES[boundary] ?? null,
    through: {
      ma: frames.map((f) => f.ma),
      elevation: frames.map((f) => f.elevation[cell]),
    },
    climate: climate && spotClimate(climate, cell, grid.count),
  }
}

function spotClimate(climate: Climate, cell: number, count: number): SpotClimate {
  const monthly = Array.from({ length: 12 }, (_, m) => climate.monthly[m * count + cell])
  const east = climate.windEast[cell]
  const north = climate.windNorth[cell]
  return {
    monthly,
    rainMm: climate.rain[cell],
    zone: koppen(monthly, climate.rain[cell]),
    ice: climate.ice[cell] === 1,
    windFrom: mod((Math.atan2(-east, -north) * 180) / Math.PI, 360),
    regime: climate.regime,
  }
}
