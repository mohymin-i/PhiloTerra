// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { loadBookmarks } from '../explore/bookmarks'
import { ExploreMenu } from './ExploreMenu'

// React needs this to run act() outside a test framework it knows.
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let container: HTMLDivElement
let root: Root

beforeEach(() => {
  localStorage.clear()
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  act(() => root.render(<ExploreMenu />))
  press('Explore')
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.restoreAllMocks()
})

function press(name: string) {
  const button = [...container.querySelectorAll('button')].find(
    (b) => (b.getAttribute('aria-label') ?? b.textContent) === name,
  )
  if (!button) throw new Error(`No button "${name}"`)
  act(() => button.click())
}
/** What the menu says about saving, as screen readers hear it. */
const said = () => container.querySelector('[role="status"]')!.textContent

it('says a view is saved once it is', () => {
  expect(said()).toBe('')
  press('Save this view')
  expect(said()).toBe('Saved on this device.')
  expect(loadBookmarks()).toHaveLength(1)
})

it('says so, and only that, when the browser refuses to store a view', () => {
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('Full', 'QuotaExceededError')
  })
  press('Save this view')
  expect(said()).toMatch(/^This browser won't keep saved views\./)
  expect(loadBookmarks()).toHaveLength(0)
})

it('stops saying a view is saved once it is deleted', () => {
  press('Save this view')
  const { name } = loadBookmarks()[0]
  press(`Delete ${name}`)
  expect(loadBookmarks()).toHaveLength(0)
  expect(said()).toBe('')
})
