import type { ErrorEvent, Map as MlMap, MapSourceDataEvent, Tile } from 'maplibre-gl'

/** Pauses before each new try at a failed tile; after the last one it counts as failed. */
export const TILE_RETRY_DELAYS_MS = [1000, 4000, 15_000]

interface Failure {
  sourceId: string
  tile: Tile
  /** Retries made so far. */
  attempts: number
  /** Waiting to retry, retrying now, or out of retries. */
  state: 'waiting' | 'loading' | 'failed'
  timer?: ReturnType<typeof setTimeout>
}

export interface TileRetry {
  /** Try every failed tile in view again now (a "Try again" button, back online). */
  retryNow(): void
  stop(): void
}

/** A tile MapLibre still shows: in view and not dropped (see its TileManager._removeTile). */
const inView = (tile: Tile) => tile.uses > 0 && !tile.aborted

const keyOf = (sourceId: string, tile: Tile) => {
  const { x, y, z } = tile.tileID.canonical
  return `${sourceId}/${z}/${x}/${y}`
}

/**
 * MapLibre never asks again for a tile whose request failed (a dropped
 * connection, a server hiccup): that square of the map stays blank until the
 * view moves far away. This tries such tiles again after growing pauses, and
 * at once when the device comes back online. `onFailed` hears how many tiles
 * in view are still missing after every retry, so the map can say so.
 */
export function retryFailedTiles(map: MlMap, onFailed: (count: number) => void): TileRetry {
  const failures = new Map<string, Failure>()
  let reported = 0

  function report() {
    let count = 0
    for (const f of failures.values()) if (f.state === 'failed' && inView(f.tile)) count++
    if (count !== reported) {
      reported = count
      onFailed(count)
    }
  }

  function forget(key: string) {
    clearTimeout(failures.get(key)?.timer)
    failures.delete(key)
  }

  function retry(key: string, f: Failure) {
    clearTimeout(f.timer)
    if (!inView(f.tile) || !map.getSource(f.sourceId)) {
      forget(key)
      return
    }
    f.attempts++
    f.state = 'loading'
    const { x, y, z } = f.tile.tileID.canonical
    // A new failure comes back as an error event, which schedules the next try.
    map.refreshTiles(f.sourceId, [{ x, y, z }])
  }

  const onError = (e: ErrorEvent & { tile?: Tile; sourceId?: string }) => {
    const { tile, sourceId } = e
    if (!tile || !sourceId) return // not a tile (the style, a sprite): GlobeMap handles those
    const key = keyOf(sourceId, tile)
    const f: Failure = failures.get(key) ?? { sourceId, tile, attempts: 0, state: 'waiting' }
    f.tile = tile
    failures.set(key, f)
    clearTimeout(f.timer)
    const delay = TILE_RETRY_DELAYS_MS[f.attempts]
    if (delay === undefined) {
      f.state = 'failed'
    } else {
      f.state = 'waiting'
      f.timer = setTimeout(() => retry(key, f), delay)
    }
    report()
  }

  const onData = (e: MapSourceDataEvent) => {
    if (!e.tile || e.tile.state !== 'loaded') return
    const key = keyOf(e.sourceId, e.tile)
    if (!failures.has(key)) return
    forget(key)
    report()
  }

  // Tiles the view has left are dropped by MapLibre, and asked for afresh if it comes back.
  const onMoveEnd = () => {
    for (const [key, f] of failures) if (!inView(f.tile)) forget(key)
    report()
  }

  function retryNow() {
    for (const [key, f] of failures) {
      f.attempts = 0
      retry(key, f)
    }
    report()
  }

  map.on('error', onError)
  map.on('sourcedata', onData)
  map.on('moveend', onMoveEnd)
  window.addEventListener('online', retryNow)

  return {
    retryNow,
    stop() {
      map.off('error', onError)
      map.off('sourcedata', onData)
      map.off('moveend', onMoveEnd)
      window.removeEventListener('online', retryNow)
      for (const key of [...failures.keys()]) forget(key)
    },
  }
}
