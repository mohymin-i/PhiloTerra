/**
 * The page's side of the world worker: requests as promises. If the worker
 * itself fails (it couldn't load, or it crashed), pending requests reject
 * and the next build starts a fresh worker, so "Try again" really retries.
 */
import type { ClimateSummary, WorkerRequest, WorkerResponse, WorldSummary } from './messages'
import type { WorldParams } from './params'
import type { Probe } from './probe'
import type { TileKind } from './tiles'
import type { Rivers, WorldVectors } from './vectors'

type Pending = { resolve: (r: WorkerResponse) => void; reject: (e: Error) => void }
type ProgressListener = (key: string, frames: number) => void
/** A request before it gets its id (Omit spread over each kind of request). */
type Request = WorkerRequest extends infer R ? (R extends unknown ? Omit<R, 'id'> : never) : never

export class WorldClient {
  private worker: Worker | null = null
  private nextId = 1
  private builds = 0
  private pending = new Map<number, Pending>()
  private listeners = new Set<ProgressListener>()

  /** Calls `listener` as each frame of a build's history is ready; returns an unsubscribe. */
  onProgress(listener: ProgressListener): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  private start(): Worker {
    const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (e: MessageEvent<WorkerResponse>) => {
      if (e.data.type === 'progress') {
        for (const listener of this.listeners) listener(e.data.key, e.data.frames)
        return
      }
      const p = this.pending.get(e.data.id)
      if (!p) return
      this.pending.delete(e.data.id)
      if (e.data.type === 'error') p.reject(new Error(e.data.message))
      else p.resolve(e.data)
    }
    worker.onerror = (e) => {
      e.preventDefault()
      const error = new Error(e.message || 'The world worker stopped')
      console.warn('PhiloTerra: world worker failed', error)
      this.stop(error)
    }
    return worker
  }

  /** Rejects what's pending and ends the worker; the next request starts a new one. */
  private stop(error: Error) {
    for (const p of this.pending.values()) p.reject(error)
    this.pending.clear()
    this.worker?.terminate()
    this.worker = null
  }

  private send(request: Request): Promise<WorkerResponse> {
    const worker = (this.worker ??= this.start())
    const id = this.nextId++
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject })
      worker.postMessage({ ...request, id })
    })
  }

  async build(params: WorldParams): Promise<WorldSummary> {
    const key = `w${++this.builds}`
    const r = await this.send({ type: 'build', key, params })
    if (r.type !== 'built') throw new Error(`Unexpected reply: ${r.type}`)
    return r.summary
  }

  async tile(
    key: string,
    frame: number,
    kind: TileKind,
    climate: string,
    z: number,
    x: number,
    y: number,
  ): Promise<ArrayBuffer> {
    const r = await this.send({ type: 'tile', key, frame, kind, climate, z, x, y })
    if (r.type !== 'tile') throw new Error(`Unexpected reply: ${r.type}`)
    return r.data
  }

  async probe(
    key: string,
    frame: number,
    climate: string,
    lat: number,
    lon: number,
  ): Promise<Probe> {
    const r = await this.send({ type: 'probe', key, frame, climate, lat, lon })
    if (r.type !== 'probe') throw new Error(`Unexpected reply: ${r.type}`)
    return r.probe
  }

  async vectors(key: string, frame: number): Promise<WorldVectors> {
    const r = await this.send({ type: 'vectors', key, frame })
    if (r.type !== 'vectors') throw new Error(`Unexpected reply: ${r.type}`)
    return r.vectors
  }

  /** The rivers at a moment, for climate settings. */
  async rivers(key: string, frame: number, climate: string): Promise<Rivers> {
    const r = await this.send({ type: 'rivers', key, frame, climate })
    if (r.type !== 'rivers') throw new Error(`Unexpected reply: ${r.type}`)
    return r.rivers
  }

  async climate(key: string, frame: number, climate: string): Promise<ClimateSummary> {
    const r = await this.send({ type: 'climate', key, frame, climate })
    if (r.type !== 'climate') throw new Error(`Unexpected reply: ${r.type}`)
    return r.summary
  }

  dispose() {
    this.stop(new Error('The world view closed'))
  }
}
