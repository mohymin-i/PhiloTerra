import { afterEach, expect, it } from 'vitest'
import { DEFAULT_PARAMS } from '../worlds/params'
import { useWorldStore } from '../worlds/store'
import { decodeWorld } from '../worlds/url'
import { useAppStore } from './store'
import { hashNow } from './syncUrl'

const start = useAppStore.getState()
afterEach(() => {
  useAppStore.setState(start, true)
  useWorldStore.getState().close()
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
