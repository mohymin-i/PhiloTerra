/**
 * Builds worlds, runs their history and draws their tiles off the main
 * thread, so the page stays responsive. The history runs a frame at a time
 * between other requests, reporting each frame as it is ready, so the
 * world's past shows at once and fills in. Only the current world is kept;
 * a request for an older one (by key) is refused.
 */
import { icosphere, type Grid } from './grid'
import { FRAME_COUNT, FRAME_MYR, history, type Frame } from './history'
import type { WorkerRequest, WorkerResponse, WorldSummary } from './messages'
import { simplexNoise, type Noise3 } from './noise'
import type { WorldParams } from './params'
import { probe } from './probe'
import { seededRandom } from './random'
import { rasterPlan, rasterizeNearest, rasterizeSmooth, type RasterPlan } from './raster'
import { buildWorld } from './tectonics'
import { plateColorSlots, renderTile, TILE_SIZE, type WorldRaster } from './tiles'
import { worldVectors } from './vectors'

/** 40,962 cells, about 1° apart. */
const GRID_LEVEL = 6
/** Raster samples every ~0.35°, finer than the grid, so blending between them adds nothing visible. */
const RASTER_WIDTH = 1024
/** Rasters kept for recent frames (each ~4 MB), so scrubbing back and forth is quick. */
const RASTER_CACHE = 4

const scope = self as unknown as {
  onmessage: ((e: MessageEvent<WorkerRequest>) => void) | null
  postMessage(message: WorkerResponse, transfer?: Transferable[]): void
}

interface Current {
  key: string
  radiusKm: number
  frames: Frame[]
  /** Plate colour slots per frame, each kept from the frame before where it can be. */
  slots: Uint8Array[]
  rasters: Map<number, WorldRaster>
  detail: Noise3
}

let grid: Grid | null = null
let plan: RasterPlan | null = null
let current: Current | null = null

function addFrame(c: Current, frame: Frame) {
  const g = grid!
  c.slots.push(
    plateColorSlots(g.offsets, g.neighbors, frame.plate, frame.plates.length, c.slots.at(-1)),
  )
  c.frames.push(frame)
}

function build(key: string, params: WorldParams): WorldSummary {
  if (typeof OffscreenCanvas === 'undefined') {
    throw new Error("This browser can't draw images off the main thread (OffscreenCanvas)")
  }
  grid ??= icosphere(GRID_LEVEL)
  plan ??= rasterPlan(grid, RASTER_WIDTH, RASTER_WIDTH / 2)
  const world = buildWorld(params, grid)
  const frames = history(world)
  const c: Current = {
    key,
    radiusKm: world.radiusKm,
    frames: [],
    slots: [],
    rasters: new Map(),
    detail: simplexNoise(seededRandom(`${params.seed}/detail`)),
  }
  addFrame(c, frames.next().value as Frame)
  current = c
  void runHistory(c, frames)
  return { key, frames: 1, totalFrames: FRAME_COUNT, frameMyr: FRAME_MYR }
}

/** Steps the history a frame at a time, yielding to other requests in between. */
async function runHistory(c: Current, frames: Generator<Frame>) {
  for (;;) {
    await new Promise((resolve) => setTimeout(resolve, 0))
    if (current !== c) return
    const next = frames.next()
    if (next.done) return
    addFrame(c, next.value)
    scope.postMessage({ id: 0, type: 'progress', key: c.key, frames: c.frames.length })
  }
}

function currentWorld(key: string, frame: number): Current {
  if (!current || current.key !== key) throw new Error(`World ${key} is no longer loaded`)
  if (!current.frames[frame]) throw new Error(`Frame ${frame} isn't ready yet`)
  return current
}

function rasterOf(c: Current, index: number): WorldRaster {
  const cached = c.rasters.get(index)
  if (cached) {
    // Most recently used last.
    c.rasters.delete(index)
    c.rasters.set(index, cached)
    return cached
  }
  const frame = c.frames[index]
  const raster: WorldRaster = {
    width: plan!.width,
    height: plan!.height,
    elevation: rasterizeSmooth(plan!, frame.elevation),
    plate: rasterizeNearest(plan!, frame.plate),
    crust: rasterizeNearest(plan!, frame.crust),
    age: rasterizeSmooth(plan!, frame.ageMyr),
    spacing: grid!.spacing,
    detail: c.detail,
    plateSlots: c.slots[index],
  }
  c.rasters.set(index, raster)
  if (c.rasters.size > RASTER_CACHE) c.rasters.delete(c.rasters.keys().next().value!)
  return raster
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
      const c = currentWorld(request.key, request.frame)
      const raster = rasterOf(c, request.frame)
      const pixels = renderTile(raster, request.kind, request.z, request.x, request.y)
      const data = await encodePng(pixels as Uint8ClampedArray<ArrayBuffer>)
      scope.postMessage({ id: request.id, type: 'tile', data }, [data])
    } else if (request.type === 'vectors') {
      const c = currentWorld(request.key, request.frame)
      scope.postMessage({
        id: request.id,
        type: 'vectors',
        vectors: worldVectors(grid!, c.frames[request.frame], c.radiusKm),
      })
    } else {
      const c = currentWorld(request.key, request.frame)
      scope.postMessage({
        id: request.id,
        type: 'probe',
        probe: probe(
          c.frames,
          request.frame,
          grid!,
          c.radiusKm,
          rasterOf(c, request.frame),
          request.lat,
          request.lon,
        ),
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
