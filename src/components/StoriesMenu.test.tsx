// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it } from 'vitest'
import site from '../../site/index.html?raw'
import { useStoryStore } from '../stories/store'
import { STORIES } from '../stories/stories'
import { StoriesMenu } from './StoriesMenu'

// React needs this to run act() outside a test framework it knows.
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let container: HTMLDivElement
let root: Root

beforeEach(() => {
  // jsdom has <dialog> but not its modal methods.
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.open = true
  }
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.open = false
  }
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  act(() => root.render(<StoriesMenu />))
  act(() => button().click())
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  useStoryStore.getState().drop()
})

const button = () => container.querySelector<HTMLButtonElement>('.menu-button')!
/** The dialog, unless it is on its way out. */
const dialog = () => container.querySelector('dialog:not([data-closing])')
const text = (element: Element | null) => element?.textContent?.trim().replace(/\s+/g, ' ')

it('closes on its × button', () => {
  expect(dialog()).not.toBeNull()
  act(() => dialog()!.querySelector<HTMLButtonElement>('[aria-label="Close"]')!.click())
  expect(dialog()).toBeNull()
  expect(button().getAttribute('aria-expanded')).toBe('false')
})

it('closes on Escape', () => {
  act(() => {
    dialog()!.dispatchEvent(new Event('cancel', { cancelable: true }))
  })
  expect(dialog()).toBeNull()
})

it('has a card for every story, which opens it', () => {
  const cards = dialog()!.querySelectorAll<HTMLButtonElement>('.story-grid button')
  expect(cards).toHaveLength(STORIES.length)
  act(() => cards[3].click())
  expect(useStoryStore.getState().story).toBe(STORIES[3])
})

it('matches the stories on the website', () => {
  const page = new DOMParser().parseFromString(site, 'text/html')
  const cards = [...page.querySelectorAll('#stories .cards a')].map((a) => ({
    href: a.getAttribute('href'),
    dates: text(a.querySelector('.when')),
    title: text(a.querySelector('.title')),
    blurb: text(a.querySelector('.blurb')),
  }))
  expect(cards).toEqual(
    STORIES.map(({ id, dates, title, blurb }) => ({
      href: `app/#story=${id}`,
      dates,
      title,
      blurb,
    })),
  )
})
