/**
 * Builds worlds and draws their tiles off the main thread, so the page stays
 * responsive. It keeps the current world; a request for an older one (by
 * key) is refused, since its tiles are no longer wanted.
 */
import { icosphere, type Grid } from './grid'
import type { WorkerRequest, WorkerResponse, WorldSummary } from './messages'
import { simplexNoise } from './noise'
import { probe } from './probe'
import { seededRandom } from './random'
import { rasterPlan, rasterizeNearest, rasterizeSmooth, type RasterPlan } from './raster'
import { buildWorld, type World } from './tectonics'
import { plateColorSlots, renderTile, TILE_SIZE, type WorldRaster } from './tiles'

/** 40,962 cells, about 1° apart. */
const GRID_LEVEL = 6
/** Raster samples every ~0.35°, finer than the grid, so blending between them adds nothing visible. */
const RASTER_WIDTH = 1024

const scope = self as unknown as {
  onmessage: ((e: MessageEvent<WorkerRequest>) => void) | null
  postMessage(message: WorkerResponse, transfer?: Transferable[]): void
}

let grid: Grid | null = null
let plan: RasterPlan | null = null
let current: { key: string; world: World; raster: WorldRaster } | null = null

function build(key: string, params: World['params']): WorldSummary {
  if (typeof OffscreenCanvas === 'undefined') {
    throw new Error("This browser can't draw images off the main thread (OffscreenCanvas)")
  }
  grid ??= icosphere(GRID_LEVEL)
  plan ??= rasterPlan(grid, RASTER_WIDTH, RASTER_WIDTH / 2)
  const world = buildWorld(params, grid)
  const raster: WorldRaster = {
    width: plan.width,
    height: plan.height,
    elevation: rasterizeSmooth(plan, world.elevation),
    plate: rasterizeNearest(plan, world.plate),
    crust: rasterizeNearest(plan, world.crust),
    spacing: grid.spacing,
    detail: simplexNoise(seededRandom(`${params.seed}/detail`)),
    plateSlots: plateColorSlots(grid.offsets, grid.neighbors, world.plate, world.plates.length),
  }
  current = { key, world, raster }
  let land = 0
  let highest = -Infinity
  let lowest = Infinity
  for (const e of world.elevation) {
    if (e > 0) land++
    highest = Math.max(highest, e)
    lowest = Math.min(lowest, e)
  }
  return {
    key,
    plates: world.plates.length,
    landPct: (100 * land) / world.elevation.length,
    highest,
    lowest,
  }
}

function currentWorld(key: string) {
  if (!current || current.key !== key) throw new Error(`World ${key} is no longer loaded`)
  return current
}

async function encodePng(pixels: Uint8ClampedArray<ArrayBuffer>): Promise<ArrayBuffer> {
  const canvas = new OffscreenCanvas(TILE_SIZE, TILE_SIZE)
  const context = canvas.getContext('2d')
  if (!context) throw new Error('No 2D canvas in this worker')
  context.putImageData(new ImageData(pixels, TILE_SIZE, TILE_SIZE), 0, 0)
  const blob = await canvas.convertToBlob({ type: 'image/png' })
  return blob.arrayBuffer()
}

scope.onmessage = async (e) => {
  const request = e.data
  try {
    if (request.type === 'build') {
      scope.postMessage({
        id: request.id,
        type: 'built',
        summary: build(request.key, request.params),
      })
    } else if (request.type === 'tile') {
      const { raster } = currentWorld(request.key)
      const pixels = renderTile(raster, request.kind, request.z, request.x, request.y)
      const data = await encodePng(pixels as Uint8ClampedArray<ArrayBuffer>)
      scope.postMessage({ id: request.id, type: 'tile', data }, [data])
    } else {
      const { world, raster } = currentWorld(request.key)
      scope.postMessage({
        id: request.id,
        type: 'probe',
        probe: probe(world, raster, request.lat, request.lon),
      })
    }
  } catch (err) {
    console.warn('PhiloTerra: world worker request failed', err)
    scope.postMessage({
      id: request.id,
      type: 'error',
      message: err instanceof Error ? err.message : String(err),
    })
  }
}
