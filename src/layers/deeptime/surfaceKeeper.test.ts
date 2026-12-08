import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Surface } from '../../data/deepTime'
import { SurfaceKeeper, type SurfaceState } from './surfaceKeeper'

const surface = (ma: number) => ({ ma }) as Surface
const DELAYS = [100, 200, 400]

/** A keeper whose loads fail for the moments in `broken`, and whose app follows its moves. */
function setup({ online = true } = {}) {
  const broken = new Set<number>()
  const load = vi.fn(async (ma: number) => {
    if (broken.has(ma)) throw new Error(`no map for ${ma}`)
    return surface(ma)
  })
  let state!: SurfaceState
  let onOnline: (() => void) | null = null
  const network = {
    online: () => online,
    onOnline(listener: () => void) {
      onOnline = listener
      return () => void (onOnline = null)
    },
  }
  // The app: its time follows goTo, and the keeper hears of it as the slider would tell it.
  const moves: number[] = []
  const keeper: SurfaceKeeper = new SurfaceKeeper({
    load,
    onChange: (s) => void (state = s),
    goTo: (ma) => {
      moves.push(ma)
      queueMicrotask(() => keeper.want(ma))
    },
    fallbackMa: 66,
    delaysMs: DELAYS,
    network,
  })
  return {
    keeper,
    load,
    broken,
    moves,
    state: () => state,
    goOnline: () => {
      online = true
      onOnline?.()
    },
  }
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('keeping deep time loaded', () => {
  it('loads the moment asked for', async () => {
    const { keeper, state } = setup()
    keeper.want(250)
    expect(state().loading).toBe(true)
    await vi.advanceTimersByTimeAsync(0)
    expect(state()).toMatchObject({ surface: { ma: 250 }, loading: false, failing: false })
  })

  it('falls back to 66 Ma when a moment fails, and goes back once it loads', async () => {
    const { keeper, broken, moves, state } = setup()
    broken.add(250)
    keeper.want(250)
    await vi.advanceTimersByTimeAsync(0)
    // The globe shows 66 Ma meanwhile.
    expect(moves).toEqual([66])
    expect(state()).toMatchObject({ surface: { ma: 66 }, failedMa: 250, gaveUp: false })
    broken.delete(250)
    await vi.advanceTimersByTimeAsync(DELAYS[0])
    expect(moves).toEqual([66, 250])
    expect(state()).toMatchObject({ surface: { ma: 250 }, failedMa: null, failing: false })
  })

  it('stays where the user went if they moved on while the failed moment was retried', async () => {
    const { keeper, broken, moves, state } = setup()
    broken.add(250)
    keeper.want(250)
    await vi.advanceTimersByTimeAsync(0)
    keeper.want(120)
    broken.delete(250)
    await vi.advanceTimersByTimeAsync(DELAYS[0] + DELAYS[1])
    expect(moves).toEqual([66])
    expect(state()).toMatchObject({ surface: { ma: 120 }, failedMa: null })
  })

  it('gives up after the last try, asking for a restart', async () => {
    const { keeper, broken, load, state } = setup()
    broken.add(250)
    broken.add(66)
    keeper.want(250)
    await vi.advanceTimersByTimeAsync(DELAYS.reduce((a, b) => a + b) + 10)
    expect(state()).toMatchObject({ gaveUp: true, failedMa: 250, failing: true })
    const tries = load.mock.calls.length
    await vi.advanceTimersByTimeAsync(10_000)
    expect(load.mock.calls.length).toBe(tries) // no more tries
  })

  it('starts afresh once everything loads again', async () => {
    const { keeper, broken, state } = setup()
    broken.add(250)
    keeper.want(250)
    await vi.advanceTimersByTimeAsync(DELAYS.reduce((a, b) => a + b) + 10)
    expect(state().gaveUp).toBe(true)
    broken.delete(250)
    keeper.want(300)
    await vi.advanceTimersByTimeAsync(0)
    expect(state()).toMatchObject({ surface: { ma: 300 }, gaveUp: false, failedMa: null })
  })

  it('waits for the connection while offline instead of using up its tries', async () => {
    const { keeper, broken, load, goOnline, state, moves } = setup({ online: false })
    broken.add(250)
    keeper.want(250)
    await vi.advanceTimersByTimeAsync(60_000)
    expect(state().gaveUp).toBe(false)
    const tries = load.mock.calls.length
    broken.delete(250)
    goOnline()
    await vi.advanceTimersByTimeAsync(0)
    expect(load.mock.calls.length).toBeGreaterThan(tries)
    expect(moves).toEqual([66, 250])
  })

  it('ignores a load that finishes after the moment changed', async () => {
    const { keeper, load, state } = setup()
    let finish!: (s: Surface) => void
    load.mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)))
    keeper.want(250)
    keeper.want(300)
    await vi.advanceTimersByTimeAsync(0)
    finish(surface(250))
    await vi.advanceTimersByTimeAsync(0)
    expect(state().surface?.ma).toBe(300)
  })
})
