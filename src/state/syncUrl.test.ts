import { afterEach, expect, it } from 'vitest'
import { DEFAULT_PARAMS } from '../worlds/params'
import { useWorldStore } from '../worlds/store'
import { decodeWorld } from '../worlds/url'
import { STORIES } from '../stories/stories'
import { useStoryStore } from '../stories/store'
import { useAppStore } from './store'
import { hashNow } from './syncUrl'

const start = useAppStore.getState()
afterEach(() => {
  useAppStore.setState(start, true)
  useWorldStore.getState().close()
  useStoryStore.getState().drop()
})

it('leaves the Earth place out of the address while an invented world is open', () => {
  useAppStore.setState({ place: { lat: 42.28, lon: -83.74 } })
  expect(hashNow()).toContain('p=42.28000,-83.74000')

  const params = { seed: 'Cthonia', ...DEFAULT_PARAMS }
  useWorldStore.getState().open(params)
  const hash = hashNow()
  expect([...new URLSearchParams(hash.slice(1)).keys()]).toEqual(['w'])
  expect(decodeWorld(hash.replace('#w=', ''))).toEqual({ params })

  useWorldStore.getState().close()
  expect(hashNow()).toContain('p=42.28000,-83.74000')
})

it('gives the step of an open story, and the place again once it closes', () => {
  useAppStore.setState({ place: { lat: 42.28, lon: -83.74 } })
  useStoryStore.getState().open(
    STORIES.find((s) => s.id === 'alexander')!,
    6,
  )
  expect(hashNow()).toBe('#story=alexander.7')
  useStoryStore.getState().close()
  expect(hashNow()).toContain('p=42.28000,-83.74000')
})
