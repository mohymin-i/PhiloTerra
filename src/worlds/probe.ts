/** What the panel shows about one spot on a world. */
import { mod } from '../lib/math'
import { latLonToVector, nearestCell } from './grid'
import { BOUNDARY, CRUST, plateVelocity, type World } from './tectonics'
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
}

const BOUNDARY_NAMES: Record<number, BoundaryName> = {
  [BOUNDARY.convergent]: 'convergent',
  [BOUNDARY.divergent]: 'divergent',
  [BOUNDARY.transform]: 'transform',
}

export function probe(world: World, raster: WorldRaster, lat: number, lon: number): Probe {
  const { grid } = world
  const [x, y, z] = latLonToVector(lat, lon)
  const cell = nearestCell(grid, x, y, z)
  const plate = world.plate[cell]

  // Split the plate's motion into east and north components here.
  const [vx, vy, vz] = plateVelocity(world.plates[plate], x, y, z, world.radiusKm)
  const phi = (lat * Math.PI) / 180
  const lambda = (lon * Math.PI) / 180
  const east = -Math.sin(lambda) * vx + Math.cos(lambda) * vy
  const north =
    -Math.sin(phi) * Math.cos(lambda) * vx -
    Math.sin(phi) * Math.sin(lambda) * vy +
    Math.cos(phi) * vz

  let boundary: number = world.boundary[cell]
  for (let k = grid.offsets[cell]; !boundary && k < grid.offsets[cell + 1]; k++) {
    boundary = world.boundary[grid.neighbors[k]]
  }

  return {
    elevation: surfaceHeight(raster, lat, lon, x, y, z, PROBE_OCTAVES),
    crust: world.crust[cell] === CRUST.continental ? 'continental' : 'oceanic',
    thicknessKm: world.thicknessKm[cell],
    ageMyr: world.ageMyr[cell],
    plate,
    plateCount: world.plates.length,
    // 1 km per million years is 0.1 cm per year.
    speedCmPerYear: Math.hypot(east, north) * 0.1,
    heading: mod((Math.atan2(east, north) * 180) / Math.PI, 360),
    boundary: BOUNDARY_NAMES[boundary] ?? null,
  }
}
