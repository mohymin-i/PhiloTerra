/**
 * Keeps deep time's map loading through failures. The surface of the moment
 * asked for is loaded; if that fails, the time moves to `fallbackMa` (deep
 * time's opening moment, loaded ahead), so the globe can still be explored,
 * and the moment is tried again in the background after each of
 * `delaysMs`, going back to it once it loads (unless the slider has moved
 * on). While the device is offline, tries wait for it to come back instead
 * of being used up. After the last one fails, `gaveUp` asks for a restart.
 */
import type { Surface } from '../../data/deepTime'

/** Pauses before each new try; after the last one fails, deep time gives up. */
export const SURFACE_RETRY_DELAYS_MS = [2000, 5000, 15_000, 30_000]

export interface SurfaceState {
  /** The latest surface loaded for the moment asked for: the one to draw. */
  surface: Surface | null
  /** The moment asked for hasn't loaded yet, nor failed. */
  loading: boolean
  /** A moment that failed and is being tried again while `fallbackMa` is shown. */
  failedMa: number | null
  /** The moment asked for failed (and is being tried again). */
  failing: boolean
  /** Every try failed: only a restart is left. */
  gaveUp: boolean
}

export interface SurfaceKeeperOptions {
  load: (ma: number) => Promise<Surface>
  onChange: (state: SurfaceState) => void
  /** Moves the app's time to a moment (the fallback, or back to one that loaded). */
  goTo: (ma: number) => void
  fallbackMa: number
  delaysMs?: number[]
  /** Online and offline events, and whether the device is online (navigator by default). */
  network?: {
    online(): boolean
    onOnline(listener: () => void): () => void
  }
}

const browserNetwork = {
  online: () => navigator.onLine,
  onOnline(listener: () => void) {
    window.addEventListener('online', listener)
    return () => window.removeEventListener('online', listener)
  },
}

export class SurfaceKeeper {
  private readonly opts: Required<SurfaceKeeperOptions>
  private state: SurfaceState = {
    surface: null,
    loading: false,
    failedMa: null,
    failing: false,
    gaveUp: false,
  }
  private wanted: number | null = null
  private attempts = 0
  private timer: ReturnType<typeof setTimeout> | undefined
  private stopWaitingOnline: (() => void) | null = null
  private disposed = false

  constructor(opts: SurfaceKeeperOptions) {
    this.opts = { delaysMs: SURFACE_RETRY_DELAYS_MS, network: browserNetwork, ...opts }
  }

  /** The moment the app now shows. */
  want(ma: number): void {
    if (this.wanted === ma) return
    this.wanted = ma
    // A move to another moment leaves the failed one behind (the fallback is ours).
    if (ma !== this.opts.fallbackMa && ma !== this.state.failedMa) this.set({ failedMa: null })
    this.set({ loading: true, failing: false })
    this.loadWanted()
  }

  dispose(): void {
    this.disposed = true
    clearTimeout(this.timer)
    this.stopWaitingOnline?.()
  }

  private set(change: Partial<SurfaceState>) {
    this.state = { ...this.state, ...change }
    if (!this.disposed) this.opts.onChange(this.state)
  }

  private loadWanted() {
    const ma = this.wanted
    if (ma === null) return
    this.opts.load(ma).then(
      (surface) => {
        if (this.disposed || this.wanted !== ma) return
        this.set({ surface, loading: false, failing: false })
        this.settle()
      },
      (error: unknown) => {
        if (this.disposed || this.wanted !== ma) return
        console.error(error)
        this.set({ loading: false, failing: true })
        if (ma !== this.opts.fallbackMa && this.state.failedMa === null) {
          this.set({ failedMa: ma })
          this.opts.goTo(this.opts.fallbackMa)
        }
        this.retryLater()
      },
    )
  }

  /** With nothing left failing, the next failure starts with a full set of tries. */
  private settle() {
    if (this.state.failing || this.state.failedMa !== null) return
    clearTimeout(this.timer)
    this.timer = undefined
    this.attempts = 0
    if (this.state.gaveUp) this.set({ gaveUp: false })
  }

  private retryLater() {
    if (this.timer !== undefined || this.stopWaitingOnline) return
    if (!this.opts.network.online()) {
      // Offline, every try would fail: wait for the connection instead.
      this.stopWaitingOnline = this.opts.network.onOnline(() => {
        this.stopWaitingOnline?.()
        this.stopWaitingOnline = null
        this.retry()
      })
      return
    }
    const delay = this.opts.delaysMs[this.attempts]
    if (delay === undefined) {
      this.set({ gaveUp: true })
      return
    }
    this.attempts++
    this.timer = setTimeout(() => {
      this.timer = undefined
      this.retry()
    }, delay)
  }

  private retry() {
    if (this.disposed) return
    if (this.state.failing) this.loadWanted()
    const failed = this.state.failedMa
    if (failed === null) return
    this.opts.load(failed).then(
      () => {
        if (this.disposed || this.state.failedMa !== failed) return
        this.set({ failedMa: null })
        // Back to the moment asked for, unless the slider has moved on since.
        if (this.wanted === this.opts.fallbackMa) this.opts.goTo(failed)
        this.settle()
      },
      (error: unknown) => {
        if (this.disposed || this.state.failedMa !== failed) return
        console.error(error)
        this.retryLater()
      },
    )
  }
}
