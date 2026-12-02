/**
 * Runs a world's history in a worker of its own, so it goes at full speed
 * while the drawing worker (worker.ts) draws tiles on another core: sharing
 * one worker, the history got a fifth of it while the view followed its
 * newest frame. Each frame, with its plate colours and named places (which
 * follow on from the frame before, so they are worked out here, in order),
 * goes straight to the drawing worker through the port the page gave both.
 * A new run replaces the one going.
 */
import { GRID_LEVEL, icosphere, type Grid } from './grid'
import { FRAME_MYR, history, MAX_PLATES } from './history'
import type { Connect, HistoryMessage, HistoryRequest } from './messages'
import { Gazetteer } from './regions'
import { buildWorld } from './tectonics'
import { plateColorSlots } from './tiles'

const scope = self as unknown as { onmessage: ((e: MessageEvent<Connect>) => void) | null }

let grid: Grid | null = null
/** The run going on, or null; a newer run replaces it. */
let current: object | null = null

async function run(port: MessagePort, { key, params }: HistoryRequest) {
  const me = {}
  current = me
  const send = (message: HistoryMessage) => port.postMessage(message)
  let frames = 0
  try {
    grid ??= icosphere(GRID_LEVEL)
    const gazetteer = new Gazetteer(params.seed, grid, FRAME_MYR, MAX_PLATES)
    let slots: Uint8Array | undefined
    for (const frame of history(buildWorld(params, grid))) {
      slots = plateColorSlots(grid.offsets, grid.neighbors, frame.plate, frame.plates.length, slots)
      send({ type: 'frame', key, frame, slots, regions: gazetteer.add(frame) })
      frames++
      // Let a newer run's request in between frames.
      await new Promise((resolve) => setTimeout(resolve, 0))
      if (current !== me) return
    }
  } catch (err) {
    console.warn('PhiloTerra: world history failed', err)
    send({ type: 'failed', key, frames, message: err instanceof Error ? err.message : String(err) })
  }
}

scope.onmessage = (e) => {
  const { port } = e.data
  port.onmessage = (m: MessageEvent<HistoryRequest>) => void run(port, m.data)
}
