// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Map as MlMap } from 'maplibre-gl'
import { TILE_RETRY_DELAYS_MS, retryFailedTiles } from './tileRetry'

type Handler = (e: object) => void

/** Just the map API the retrier uses. */
function fakeMap() {
  const handlers = new Map<string, Set<Handler>>()
  const sources = new Set(['streets'])
  const map = {
    refreshTiles: vi.fn(),
    getSource: (id: string) => (sources.has(id) ? {} : undefined),
    on: (type: string, fn: Handler) =>
      handlers.set(type, (handlers.get(type) ?? new Set()).add(fn)),
    off: (type: string, fn: Handler) => handlers.get(type)?.delete(fn),
    fire: (type: string, e: object) => handlers.get(type)?.forEach((fn) => fn(e)),
    sources,
  }
  return map
}

const tile = (x = 1, y = 2, z = 3) => ({
  tileID: { canonical: { x, y, z } },
  uses: 1,
  aborted: false,
  state: 'errored',
})

describe('retryFailedTiles', () => {
  let map: ReturnType<typeof fakeMap>
  let failed: ReturnType<typeof vi.fn<(n: number) => void>>
  let stop: () => void

  beforeEach(() => {
    vi.useFakeTimers()
    map = fakeMap()
    failed = vi.fn<(n: number) => void>()
    stop = retryFailedTiles(map as unknown as MlMap, failed).stop
  })
  afterEach(() => {
    stop()
    vi.useRealTimers()
  })

  const fail = (t: ReturnType<typeof tile>) =>
    map.fire('error', { error: new Error('dropped'), tile: t, sourceId: 'streets' })

  it('asks again for a failed tile after growing pauses, then reports it', () => {
    const t = tile()
    for (const delay of TILE_RETRY_DELAYS_MS) {
      fail(t)
      vi.advanceTimersByTime(delay - 1)
      expect(map.refreshTiles).toHaveBeenCalledTimes(TILE_RETRY_DELAYS_MS.indexOf(delay))
      vi.advanceTimersByTime(1)
      expect(map.refreshTiles).toHaveBeenLastCalledWith('streets', [{ x: 1, y: 2, z: 3 }])
    }
    expect(failed).not.toHaveBeenCalled()
    fail(t) // the last retry failed too
    expect(failed).toHaveBeenLastCalledWith(1)
    vi.runAllTimers()
    expect(map.refreshTiles).toHaveBeenCalledTimes(TILE_RETRY_DELAYS_MS.length)
  })

  it('clears the report once the tile loads', () => {
    const t = tile()
    for (let i = 0; i <= TILE_RETRY_DELAYS_MS.length; i++) {
      fail(t)
      vi.runAllTimers()
    }
    expect(failed).toHaveBeenLastCalledWith(1)
    map.fire('sourcedata', { sourceId: 'streets', tile: { ...t, state: 'loaded' } })
    expect(failed).toHaveBeenLastCalledWith(0)
  })

  it('stops retrying a tile that loaded', () => {
    const t = tile()
    fail(t)
    map.fire('sourcedata', { sourceId: 'streets', tile: { ...t, state: 'loaded' } })
    vi.runAllTimers()
    expect(map.refreshTiles).not.toHaveBeenCalled()
  })

  it('drops tiles the view has left, and tiles of removed sources', () => {
    const gone = tile(1)
    const removed = tile(2)
    fail(gone)
    fail(removed)
    gone.uses = 0
    map.sources.delete('streets')
    vi.runAllTimers()
    expect(map.refreshTiles).not.toHaveBeenCalled()
    expect(failed).not.toHaveBeenCalled()
  })

  it('forgets failed tiles that leave the view when the map moves', () => {
    const t = tile()
    for (let i = 0; i <= TILE_RETRY_DELAYS_MS.length; i++) {
      fail(t)
      vi.runAllTimers()
    }
    expect(failed).toHaveBeenLastCalledWith(1)
    t.uses = 0
    map.fire('moveend', {})
    expect(failed).toHaveBeenLastCalledWith(0)
  })

  it('ignores errors that are not about a tile', () => {
    map.fire('error', { error: new Error('sprite missing') })
    vi.runAllTimers()
    expect(map.refreshTiles).not.toHaveBeenCalled()
    expect(failed).not.toHaveBeenCalled()
  })

  it('retries everything at once when the device comes back online', () => {
    const t = tile()
    for (let i = 0; i <= TILE_RETRY_DELAYS_MS.length; i++) {
      fail(t)
      vi.runAllTimers()
    }
    map.refreshTiles.mockClear()
    window.dispatchEvent(new Event('online'))
    expect(map.refreshTiles).toHaveBeenCalledTimes(1)
    // A fresh round of retries: the report waits for them.
    expect(failed).toHaveBeenLastCalledWith(0)
    fail(t)
    vi.advanceTimersByTime(TILE_RETRY_DELAYS_MS[1])
    expect(map.refreshTiles).toHaveBeenCalledTimes(2)
  })
})
