/**
 * The page's side of the world workers: requests to the drawing worker as
 * promises. The page starts it and the history worker together, with a
 * channel between them for the frames. If either fails (it couldn't load,
 * or it crashed), pending requests reject and the next build starts fresh
 * workers, so "Try again" really retries.
 */
import type { Almanac } from './almanac'
import type {
  ClimateSummary,
  Connect,
  WorkerRequest,
  WorkerResponse,
  WorldSummary,
} from './messages'
import type { WorldParams } from './params'
import type { Probe } from './probe'
import type { TileKind } from './tiles'
import type { CurrentLines, Rivers, WorldVectors } from './vectors'

type Pending = { resolve: (r: WorkerResponse) => void; reject: (e: Error) => void }
/** Frames of a build's history ready so far, and why it stopped if it did. */
type ProgressListener = (key: string, frames: number, error?: string) => void
/** A request before it gets its id (Omit spread over each kind of request). */
type Request = WorkerRequest extends infer R ? (R extends unknown ? Omit<R, 'id'> : never) : never

export class WorldClient {
  private worker: Worker | null = null
  private history: Worker | null = null
  private nextId = 1
  private builds = 0
  private pending = new Map<number, Pending>()
  private listeners = new Set<ProgressListener>()

  /** Calls `listener` as each frame of a build's history is ready, or if it stops; returns an unsubscribe. */
  onProgress(listener: ProgressListener): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  private start(): Worker {
    const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
    const history = new Worker(new URL('./historyWorker.ts', import.meta.url), { type: 'module' })
    const { port1, port2 } = new MessageChannel()
    worker.postMessage({ type: 'connect', port: port1 } satisfies Connect, [port1])
    history.postMessage({ type: 'connect', port: port2 } satisfies Connect, [port2])
    this.history = history
    worker.onmessage = (e: MessageEvent<WorkerResponse>) => {
      if (e.data.type === 'progress') {
        const { key, frames, error } = e.data
        for (const listener of this.listeners) listener(key, frames, error)
        return
      }
      const p = this.pending.get(e.data.id)
      if (!p) return
      this.pending.delete(e.data.id)
      if (e.data.type === 'error') p.reject(new Error(e.data.message))
      else p.resolve(e.data)
    }
    const failed = (e: ErrorEvent) => {
      e.preventDefault()
      const error = new Error(e.message || 'The world worker stopped')
      console.warn('PhiloTerra: world worker failed', error)
      this.stop(error)
    }
    worker.onerror = failed
    history.onerror = failed
    return worker
  }

  /** Rejects what's pending and ends the workers; the next request starts new ones. */
  private stop(error: Error) {
    for (const p of this.pending.values()) p.reject(error)
    this.pending.clear()
    this.worker?.terminate()
    this.history?.terminate()
    this.worker = null
    this.history = null
  }

  /** Sends a request; aborting `signal` drops it, in the worker too if it's still waiting there. */
  private send(request: Request, signal?: AbortSignal): Promise<WorkerResponse> {
    const worker = (this.worker ??= this.start())
    const id = this.nextId++
    return new Promise((resolve, reject) => {
      const aborted = () => {
        this.pending.delete(id)
        worker.postMessage({ type: 'cancel', id } satisfies WorkerRequest)
        reject(new DOMException('No longer needed', 'AbortError'))
      }
      if (signal?.aborted) return reject(new DOMException('No longer needed', 'AbortError'))
      signal?.addEventListener('abort', aborted, { once: true })
      const done = () => signal?.removeEventListener('abort', aborted)
      this.pending.set(id, {
        resolve: (r) => (done(), resolve(r)),
        reject: (e) => (done(), reject(e)),
      })
      worker.postMessage({ ...request, id })
    })
  }

  async build(params: WorldParams): Promise<WorldSummary> {
    const key = `w${++this.builds}`
    const r = await this.send({ type: 'build', key, params })
    if (r.type !== 'built') throw new Error(`Unexpected reply: ${r.type}`)
    return r.summary
  }

  /** A tile as a PNG; aborting `signal` stops it being drawn if it hasn't been yet. */
  async tile(
    key: string,
    frame: number,
    kind: TileKind,
    climate: string,
    z: number,
    x: number,
    y: number,
    signal?: AbortSignal,
  ): Promise<ArrayBuffer> {
    const r = await this.send({ type: 'tile', key, frame, kind, climate, z, x, y }, signal)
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

  /** The ocean currents at a moment, for climate settings (null on a tidally locked world). */
  async currents(key: string, frame: number, climate: string): Promise<CurrentLines | null> {
    const r = await this.send({ type: 'currents', key, frame, climate })
    if (r.type !== 'currents') throw new Error(`Unexpected reply: ${r.type}`)
    return r.currents
  }

  async climate(key: string, frame: number, climate: string): Promise<ClimateSummary> {
    const r = await this.send({ type: 'climate', key, frame, climate })
    if (r.type !== 'climate') throw new Error(`Unexpected reply: ${r.type}`)
    return r.summary
  }

  /** The world's facts at a moment, for climate settings. */
  async almanac(key: string, frame: number, climate: string): Promise<Almanac> {
    const r = await this.send({ type: 'almanac', key, frame, climate })
    if (r.type !== 'almanac') throw new Error(`Unexpected reply: ${r.type}`)
    return r.almanac
  }

  dispose() {
    this.stop(new Error('The world view closed'))
  }
}
