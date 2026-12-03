import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_PARAMS } from './params'
import { FIRST_WORLD, useWorldStore } from './store'

const saved = new Map<string, string>()

describe('opening a world from Explore', () => {
  beforeEach(() => {
    saved.clear()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => saved.get(key) ?? null,
      setItem: (key: string, value: string) => void saved.set(key, value),
    })
    useWorldStore.getState().close()
    return () => {
      vi.unstubAllGlobals()
    }
  })

  const opened = () => {
    useWorldStore.getState().openFromExplore()
    const { world } = useWorldStore.getState()
    if (world.status !== 'open') throw new Error(`The world is ${world.status}`)
    return world.params
  }

  it('starts with Cthonia, then makes a new world each time', () => {
    expect(opened()).toEqual({ seed: 'Cthonia', ...DEFAULT_PARAMS })
    expect(FIRST_WORLD).toBe('Cthonia')
    const [second, third] = [opened().seed, opened().seed]
    expect(second).not.toBe(FIRST_WORLD)
    expect(third).not.toBe(second)
  })
})
