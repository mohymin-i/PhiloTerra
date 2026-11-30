/** Messages between the page and the world worker (src/worlds/worker.ts). */
import type { WorldParams } from './params'
import type { Probe } from './probe'
import type { TileKind } from './tiles'

export interface WorldSummary {
  /** Names this build in tile URLs, so tiles of an older world are never mixed in. */
  key: string
  plates: number
  /** Share of the surface above sea level, percent. */
  landPct: number
  /** Highest and lowest points, metres. */
  highest: number
  lowest: number
}

export type WorkerRequest =
  | { id: number; type: 'build'; key: string; params: WorldParams }
  | { id: number; type: 'tile'; key: string; kind: TileKind; z: number; x: number; y: number }
  | { id: number; type: 'probe'; key: string; lat: number; lon: number }

export type WorkerResponse =
  | { id: number; type: 'built'; summary: WorldSummary }
  | { id: number; type: 'tile'; data: ArrayBuffer }
  | { id: number; type: 'probe'; probe: Probe }
  | { id: number; type: 'error'; message: string }
