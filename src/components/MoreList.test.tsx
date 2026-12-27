// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { MoreList } from './MoreList'

// React needs this to run act() outside a test framework it knows.
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let container: HTMLDivElement
let root: Root

beforeEach(() => {
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
})

const show = (count: number, link = true) =>
  act(() =>
    root.render(
      <MoreList items={Array.from({ length: count }, (_, i) => i)} first={25} itemKey={(i) => i}>
        {(i) => (link ? <a href={`#${i}`}>Item {i}</a> : `Item ${i}`)}
      </MoreList>,
    ),
  )
const items = () => container.querySelectorAll('li').length
const button = () => container.querySelector('button')
const press = () => act(() => button()!.click())

it('shows the rest a step at a time, with the focus on the first new item', () => {
  show(83)
  expect(items()).toBe(25)
  expect(button()!.textContent).toBe('Show 50 more of 58')
  press()
  expect(items()).toBe(75)
  expect(document.activeElement!.textContent).toBe('Item 25')
  expect(button()!.textContent).toBe('Show 8 more')
  press()
  expect(items()).toBe(83)
  expect(document.activeElement!.textContent).toBe('Item 75')
  expect(button()).toBeNull()
})

it('focuses an item with no link in it, and needs no button for a short list', () => {
  show(26, false)
  press()
  expect(document.activeElement!.textContent).toBe('Item 25')
  show(25)
  expect(button()).toBeNull()
})
