/**
 * Messages between the page and the drawing worker (src/worlds/worker.ts),
 * and between that and the history worker (historyWorker.ts).
 */
import type { Almanac } from './almanac'
import type { Frame } from './history'
import type { WorldParams } from './params'
import type { Probe } from './probe'
import type { FrameRegions } from './regions'
import type { TileKind } from './tiles'
import type { CurrentLines, Rivers, WorldVectors } from './vectors'

export interface WorldSummary {
  /** Names this build in tile URLs, so tiles of an older world are never mixed in. */
  key: string
  /** Frames of its history ready so far (the first comes with the build), and in all. */
  frames: number
  totalFrames: number
  /** Million years between frames. */
  frameMyr: number
}

/** A climate's global picture, for the legend. */
export interface ClimateSummary {
  regime: 'runaway' | 'snowball' | 'temperate'
  meanTemperature: number
  meanRain: number
  /** The land's own average rain and snow, mm a year (null without land). */
  landRain: number | null
}

export type WorkerRequest =
  | { id: number; type: 'build'; key: string; params: WorldParams }
  | {
      id: number
      type: 'tile'
      key: string
      frame: number
      kind: TileKind
      /** The climate settings (climateKey), for climate maps. */
      climate: string
      z: number
      x: number
      y: number
    }
  | {
      id: number
      type: 'probe'
      key: string
      frame: number
      climate: string
      lat: number
      lon: number
    }
  | { id: number; type: 'vectors'; key: string; frame: number }
  | { id: number; type: 'rivers'; key: string; frame: number; climate: string }
  | { id: number; type: 'currents'; key: string; frame: number; climate: string }
  | { id: number; type: 'climate'; key: string; frame: number; climate: string }
  | { id: number; type: 'almanac'; key: string; frame: number; climate: string }
  /** A tile no longer needed (by its request's id): dropped if not yet drawn, with no reply. */
  | { id: number; type: 'cancel' }

export type WorkerResponse =
  | { id: number; type: 'built'; summary: WorldSummary }
  | { id: number; type: 'tile'; data: ArrayBuffer }
  | { id: number; type: 'probe'; probe: Probe }
  | { id: number; type: 'vectors'; vectors: WorldVectors }
  | { id: number; type: 'rivers'; rivers: Rivers }
  /** Null on a tidally locked world, which has no wind-driven currents in this model. */
  | { id: number; type: 'currents'; currents: CurrentLines | null }
  | { id: number; type: 'climate'; summary: ClimateSummary }
  | { id: number; type: 'almanac'; almanac: Almanac }
  | { id: number; type: 'error'; message: string }
  /**
   * Unrequested (id 0): another frame of a build's history is ready, or the
   * history stopped (`error`) after `frames` frames.
   */
  | { id: 0; type: 'progress'; key: string; frames: number; error?: string }

/** The page's first message to each worker: its end of the channel between them. */
export interface Connect {
  type: 'connect'
  port: MessagePort
}

/** From the drawing worker to the history worker: work out this world's history. */
export interface HistoryRequest {
  key: string
  params: WorldParams
}

/** From the history worker: each frame as it is ready, or why the history stopped. */
export type HistoryMessage =
  | { type: 'frame'; key: string; frame: Frame; slots: Uint8Array; regions: FrameRegions }
  | { type: 'failed'; key: string; frames: number; message: string }
