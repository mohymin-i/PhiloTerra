// @vitest-environment jsdom
import { act, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { useBanner } from '../explore/banner'
import { JumpBanner } from './JumpBanner'
import { MapLayerStatus, StatusSlot } from './ui'

// React needs this to run act() outside a test framework it knows.
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let container: HTMLDivElement
let root: Root
const show = (node: ReactNode) => act(() => root.render(node))
const statuses = () => [...container.querySelectorAll('[role="status"]')]

beforeEach(() => {
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  useBanner.setState({ banner: null })
})

/** Everything the page's status messages say, each time that changes. */
function heard() {
  const said: string[] = []
  const watch = new MutationObserver(() => {
    const now = statuses().map((s) => s.textContent)
    said.push(now.length ? now.join('|') : 'no place for it')
  })
  watch.observe(container, { childList: true, subtree: true, characterData: true })
  return { said, stop: () => watch.disconnect() }
}

it('puts the place for a message on the page before the message', async () => {
  // Without act, React draws and then runs effects, as in the app.
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = false
  const { said, stop } = heard()
  root.render(<StatusSlot>Saved</StatusSlot>)
  await expect.poll(() => container.textContent).toBe('Saved')
  stop()
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  expect(said).toEqual(['', 'Saved'])
})

it('keeps the place on the page when the message goes', () => {
  show(<StatusSlot>Saved</StatusSlot>)
  const [slot] = statuses()
  show(<StatusSlot>{null}</StatusSlot>)
  expect(statuses()).toEqual([slot])
  // Quite empty, or it would leave a gap (.status-slot:empty in index.css).
  expect(slot.childNodes).toHaveLength(0)
})

it('says what the view jumped to in a place that was there already', () => {
  show(<JumpBanner />)
  const [slot] = statuses()
  expect(slot.textContent).toBe('')
  act(() => useBanner.getState().show({ title: 'The Moon landing' }))
  expect(statuses()).toEqual([slot])
  expect(slot.textContent).toBe('The Moon landing')
  act(() => useBanner.getState().clear())
  expect(statuses()).toEqual([slot])
  expect(slot.textContent).toBe('')
})

it('says a map layer is loading only while it is, and that it failed as an alert', () => {
  const layer = (query: { loading: boolean; error?: unknown }) => (
    <MapLayerStatus
      query={{ error: undefined, ...query }}
      what="the reefs"
      loading="Loading reefs…"
    />
  )
  show(layer({ loading: false }))
  const [slot] = statuses()
  show(layer({ loading: true }))
  expect(slot.textContent).toBe('Loading reefs…')
  show(layer({ loading: false }))
  expect(statuses()).toEqual([slot])
  expect(slot.textContent).toBe('')
  show(layer({ loading: false, error: new Error('offline') }))
  expect(container.querySelector('[role="alert"]')!.textContent).toBe("Couldn't load the reefs.")
})
