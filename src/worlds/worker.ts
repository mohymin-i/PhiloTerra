/**
 * Draws a world's tiles and works out its climates and the panel's facts off
 * the main thread, so the page stays responsive. Its history runs in a
 * worker of its own (historyWorker.ts), which sends each frame here as it
 * is ready; once a frame is here the page hears of it, so the world's past
 * shows at once and fills in, and a tile is never asked of a frame not yet
 * here. Only the current world is kept; a request for an older one (by key)
 * is refused.
 */
import { almanac } from './almanac'
import { cellLatLon, GRID_LEVEL, icosphere, type Grid } from './grid'
import { FRAME_COUNT, FRAME_MYR, type Frame } from './history'
import type {
  Connect,
  HistoryMessage,
  HistoryRequest,
  WorkerRequest,
  WorkerResponse,
  WorldSummary,
} from './messages'
import { simplexNoise, type Noise3 } from './noise'
import { derive, withClimate, type WorldParams } from './params'
import { probe } from './probe'
import { seededRandom } from './random'
import { plateRegions, type FrameRegions } from './regions'
import { rasterPlan, rasterizeNearest, rasterizeSmooth, type RasterPlan } from './raster'
import {
  CLIMATE_KINDS,
  PROBE_OCTAVES,
  renderTile,
  surfaceHeight,
  TILE_SIZE,
  worldRaster,
  type ClimateRaster,
  type WorldRaster,
} from './tiles'
import { currentLines, riverLines, worldVectors } from './vectors'
import { koppen, ZONE_CODES } from './biomes'
import { computeClimate, type Climate } from './climate'
import { oceanCurrents, type Currents } from './currents'
import { hydrology, type Hydrology } from './hydrology'

/** Raster samples every ~0.35°, finer than the grid, so blending between them adds nothing visible. */
const RASTER_WIDTH = 1024
/** Rasters kept for recent frames (each ~4 MB), so scrubbing back and forth is quick. */
const RASTER_CACHE = 4

const scope = self as unknown as {
  onmessage: ((e: MessageEvent<WorkerRequest | Connect>) => void) | null
  postMessage(message: WorkerResponse, transfer?: Transferable[]): void
}

interface Current {
  key: string
  params: WorldParams
  /** The build request, until the history's first frame comes to answer it. */
  buildId: number | null
  /** Climates (and where their water goes) worked out, by frame and climate settings (most recent last). */
  climates: Map<string, ClimateEntry>
  radiusKm: number
  frames: Frame[]
  /** Plate colour slots per frame, each kept from the frame before where it can be. */
  slots: Uint8Array[]
  /** The named places of each frame, names carried on from the frame before. */
  regions: FrameRegions[]
  rasters: Map<number, WorldRaster>
  detail: Noise3
}

interface ClimateEntry {
  climate: Climate
  water: Hydrology
  raster: ClimateRaster
  /** Whether plants cover the land. */
  life: boolean
  /** The land's average rain, mm a year (null without land). */
  landRain: number | null
  /** The ocean currents its winds drive, once asked for (null: a tidally locked world has none). */
  currents?: Currents | null
}

let grid: Grid | null = null
let plan: RasterPlan | null = null
let current: Current | null = null
/** This worker's end of the channel to the history worker. */
let historyPort: MessagePort | null = null

/** Starts a world: its history is asked for, and the build answered with its first frame. */
function build(id: number, key: string, params: WorldParams) {
  if (typeof OffscreenCanvas === 'undefined') {
    throw new Error("This browser can't draw images off the main thread (OffscreenCanvas)")
  }
  if (!historyPort) throw new Error("The world's history worker isn't connected")
  grid ??= icosphere(GRID_LEVEL)
  plan ??= rasterPlan(grid, RASTER_WIDTH, RASTER_WIDTH / 2)
  if (current?.buildId != null) {
    scope.postMessage({ id: current.buildId, type: 'error', message: 'A newer world replaced it' })
  }
  current = {
    key,
    params,
    buildId: id,
    climates: new Map(),
    radiusKm: derive(params).radiusKm,
    frames: [],
    slots: [],
    regions: [],
    rasters: new Map(),
    detail: simplexNoise(seededRandom(`${params.seed}/detail`)),
  }
  historyPort.postMessage({ key, params } satisfies HistoryRequest)
}

/** A frame of the current world's history, or the news that it stopped. */
function onHistory(message: HistoryMessage) {
  const c = current
  if (!c || c.key !== message.key) return
  if (message.type === 'failed') {
    if (c.buildId === null) {
      scope.postMessage({
        id: 0,
        type: 'progress',
        key: c.key,
        frames: c.frames.length,
        error: message.message,
      })
    } else {
      scope.postMessage({ id: c.buildId, type: 'error', message: message.message })
      current = null
    }
    return
  }
  c.frames.push(message.frame)
  c.slots.push(message.slots)
  c.regions.push(message.regions)
  if (c.buildId === null) {
    scope.postMessage({ id: 0, type: 'progress', key: c.key, frames: c.frames.length })
  } else {
    const summary: WorldSummary = {
      key: c.key,
      frames: 1,
      totalFrames: FRAME_COUNT,
      frameMyr: FRAME_MYR,
    }
    scope.postMessage({ id: c.buildId, type: 'built', summary })
    c.buildId = null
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
  const raster = worldRaster(plan!, grid!, c.frames[index], c.detail, c.slots[index])
  c.rasters.set(index, raster)
  if (c.rasters.size > RASTER_CACHE) c.rasters.delete(c.rasters.keys().next().value!)
  return raster
}

/** Climates kept (each ~3 MB with its raster). */
const CLIMATE_CACHE = 3

/** The climate for a frame and climate settings, worked out once and kept. */
function climateOf(c: Current, frame: number, settings: string) {
  const id = `${frame}/${settings}`
  const cached = c.climates.get(id)
  if (cached) {
    c.climates.delete(id)
    c.climates.set(id, cached)
    return cached
  }
  const params = withClimate(c.params, settings)
  const climate = computeClimate(c.frames[frame], grid!, params)
  const elevation = c.frames[frame].elevation
  const { life } = params
  const water = hydrology(grid!, elevation, climate.rain, climate.evaporation, c.radiusKm, life)
  const count = grid!.count
  const zones = new Uint8Array(count)
  const annual = new Float32Array(count)
  const months = new Array<number>(12)
  const rains = new Array<number>(12)
  let land = 0
  let landRain = 0
  for (let cell = 0; cell < count; cell++) {
    let sum = 0
    for (let m = 0; m < 12; m++) {
      months[m] = climate.monthly[m * count + cell]
      rains[m] = climate.monthlyRain[m * count + cell]
      sum += months[m]
    }
    annual[cell] = sum / 12
    zones[cell] = ZONE_CODES.indexOf(koppen(months, rains).code)
    if (elevation[cell] <= 0) continue
    land++
    landRain += climate.rain[cell]
  }
  const raster: ClimateRaster = {
    annual: rasterizeSmooth(plan!, annual),
    rain: rasterizeSmooth(plan!, climate.rain),
    zone: rasterizeNearest(plan!, zones),
    ice: rasterizeNearest(plan!, climate.ice),
    lakeLevel: rasterizeNearest(plan!, water.lakeLevel),
    lake: rasterizeNearest(plan!, water.lake),
    life,
  }
  const entry: ClimateEntry = {
    climate,
    water,
    raster,
    life,
    landRain: land ? landRain / land : null,
  }
  c.climates.set(id, entry)
  if (c.climates.size > CLIMATE_CACHE) c.climates.delete(c.climates.keys().next().value!)
  return entry
}

/** The ocean currents for a frame and climate settings, worked out once with its climate and kept. */
function currentsOf(c: Current, frame: number, settings: string): Currents | null {
  const entry = climateOf(c, frame, settings)
  if (entry.currents === undefined) {
    const params = withClimate(c.params, settings)
    entry.currents = oceanCurrents(
      grid!,
      c.frames[frame].elevation,
      derive(params),
      params.dayHours,
    )
  }
  return entry.currents
}

type TileRequest = Extract<WorkerRequest, { type: 'tile' }>

/**
 * Tiles waiting to be drawn, by request id, oldest first. They are drawn one
 * at a time, and each yields while its PNG is encoded, so a cancel (a tile
 * MapLibre no longer needs: the view moved on, or a frame was dropped for a
 * newer one) gets in to drop the ones still waiting, and other requests
 * don't wait behind a whole frame's tiles.
 */
const tiles = new Map<number, TileRequest>()
let drawing = false

async function drawTiles() {
  if (drawing) return
  drawing = true
  try {
    for (let next = tiles.entries().next(); !next.done; next = tiles.entries().next()) {
      const [id, request] = next.value
      tiles.delete(id)
      try {
        const c = currentWorld(request.key, request.frame)
        let raster = rasterOf(c, request.frame)
        if (CLIMATE_KINDS.includes(request.kind)) {
          raster = { ...raster, climate: climateOf(c, request.frame, request.climate).raster }
        }
        const pixels = renderTile(raster, request.kind, request.z, request.x, request.y)
        const data = await encodePng(pixels as Uint8ClampedArray<ArrayBuffer>)
        scope.postMessage({ id, type: 'tile', data }, [data])
      } catch (err) {
        fail(id, err)
      }
    }
  } finally {
    drawing = false
  }
}

function fail(id: number, err: unknown) {
  console.warn('PhiloTerra: world worker request failed', err)
  scope.postMessage({
    id,
    type: 'error',
    message: err instanceof Error ? err.message : String(err),
  })
}

async function encodePng(pixels: Uint8ClampedArray<ArrayBuffer>): Promise<ArrayBuffer> {
  const canvas = new OffscreenCanvas(TILE_SIZE, TILE_SIZE)
  const context = canvas.getContext('2d')
  if (!context) throw new Error('No 2D canvas in this worker')
  context.putImageData(new ImageData(pixels, TILE_SIZE, TILE_SIZE), 0, 0)
  const blob = await canvas.convertToBlob({ type: 'image/png' })
  return blob.arrayBuffer()
}

scope.onmessage = (e) => {
  const request = e.data
  if (request.type === 'connect') {
    historyPort = request.port
    historyPort.onmessage = (m: MessageEvent<HistoryMessage>) => onHistory(m.data)
    return
  }
  if (request.type === 'cancel') {
    tiles.delete(request.id)
    return
  }
  if (request.type === 'tile') {
    tiles.set(request.id, request)
    void drawTiles()
    return
  }
  try {
    if (request.type === 'build') {
      build(request.id, request.key, request.params)
    } else if (request.type === 'climate') {
      const c = currentWorld(request.key, request.frame)
      const { climate, landRain } = climateOf(c, request.frame, request.climate)
      scope.postMessage({
        id: request.id,
        type: 'climate',
        summary: {
          regime: climate.regime,
          meanTemperature: climate.meanTemperature,
          meanRain: climate.meanRain,
          landRain,
        },
      })
    } else if (request.type === 'almanac') {
      const c = currentWorld(request.key, request.frame)
      const { climate, water } = climateOf(c, request.frame, request.climate)
      const raster = rasterOf(c, request.frame)
      const { xyz } = grid!
      // As the probe reads it, so a place picked in the Almanac has the same height in the panel.
      const drawnHeight = (cell: number) => {
        const { lat, lon } = cellLatLon(grid!, cell)
        const at = 3 * cell
        return surfaceHeight(raster, lat, lon, xyz[at], xyz[at + 1], xyz[at + 2], PROBE_OCTAVES)
      }
      scope.postMessage({
        id: request.id,
        type: 'almanac',
        almanac: almanac(
          grid!,
          c.frames[request.frame],
          c.radiusKm,
          c.regions[request.frame],
          c.params.seed,
          climate,
          water,
          drawnHeight,
        ),
      })
    } else if (request.type === 'rivers') {
      const c = currentWorld(request.key, request.frame)
      const { water } = climateOf(c, request.frame, request.climate)
      scope.postMessage({
        id: request.id,
        type: 'rivers',
        rivers: riverLines(grid!, c.frames[request.frame].elevation, water),
      })
    } else if (request.type === 'currents') {
      const c = currentWorld(request.key, request.frame)
      const currents = currentsOf(c, request.frame, request.climate)
      scope.postMessage({
        id: request.id,
        type: 'currents',
        currents: currents && currentLines(currents),
      })
    } else if (request.type === 'vectors') {
      const c = currentWorld(request.key, request.frame)
      const frame = c.frames[request.frame]
      const { land, water, range } = c.regions[request.frame]
      const regions = [...land, ...water, ...range, ...plateRegions(grid!, frame, c.params.seed)]
      scope.postMessage({
        id: request.id,
        type: 'vectors',
        vectors: worldVectors(grid!, frame, c.radiusKm, regions),
      })
    } else {
      const c = currentWorld(request.key, request.frame)
      const { climate, water, life } = climateOf(c, request.frame, request.climate)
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
          climate,
          water,
          c.regions[request.frame],
          () => currentsOf(c, request.frame, request.climate),
          life,
        ),
      })
    }
  } catch (err) {
    fail(request.id, err)
  }
}
