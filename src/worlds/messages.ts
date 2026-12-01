/** Messages between the page and the world worker (src/worlds/worker.ts). */
import type { WorldParams } from './params'
import type { Probe } from './probe'
import type { TileKind } from './tiles'
import type { Rivers, WorldVectors } from './vectors'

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
  | { id: number; type: 'climate'; key: string; frame: number; climate: string }

export type WorkerResponse =
  | { id: number; type: 'built'; summary: WorldSummary }
  | { id: number; type: 'tile'; data: ArrayBuffer }
  | { id: number; type: 'probe'; probe: Probe }
  | { id: number; type: 'vectors'; vectors: WorldVectors }
  | { id: number; type: 'rivers'; rivers: Rivers }
  | { id: number; type: 'climate'; summary: ClimateSummary }
  | { id: number; type: 'error'; message: string }
  /** Unrequested (id 0): another frame of a build's history is ready. */
  | { id: 0; type: 'progress'; key: string; frames: number }
