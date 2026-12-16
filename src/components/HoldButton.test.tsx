// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { HoldButton } from './HoldButton'

// React needs this to run act() outside a test framework it knows.
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let container: HTMLDivElement
let root: Root
const onConfirm = vi.fn()
const onClickInstead = vi.fn()

beforeEach(() => {
  vi.useFakeTimers()
  onConfirm.mockReset()
  onClickInstead.mockReset()
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  act(() =>
    root.render(
      <HoldButton action="delete the note" onConfirm={onConfirm} onClickInstead={onClickInstead}>
        Delete
      </HoldButton>,
    ),
  )
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.useRealTimers()
})

const button = () => container.querySelector('button')!
const hint = () => container.querySelector('[role="status"]')!.textContent

/** A pointer event as a mouse or a finger sends it (jsdom has no PointerEvent). */
function pointer(type: string) {
  const event = new MouseEvent(type, { bubbles: true, button: 0 })
  Object.defineProperty(event, 'isPrimary', { value: true })
  button().dispatchEvent(event)
}
function key(type: 'keydown' | 'keyup', key = ' ') {
  button().dispatchEvent(new KeyboardEvent(type, { key, bubbles: true, cancelable: true }))
}

it('goes ahead once the press has been held', () => {
  act(() => pointer('pointerdown'))
  act(() => vi.advanceTimersByTime(800))
  expect(onConfirm).not.toHaveBeenCalled()
  act(() => vi.advanceTimersByTime(100))
  expect(onConfirm).toHaveBeenCalledOnce()
  act(() => pointer('pointerup'))
  act(() => button().click())
  // The click that ends the press is its own, not a second way in.
  expect(onClickInstead).not.toHaveBeenCalled()
  expect(hint()).toBe('')
})

it('stops if let go too soon, and says to hold it', () => {
  act(() => pointer('pointerdown'))
  act(() => vi.advanceTimersByTime(400))
  act(() => pointer('pointerup'))
  act(() => button().click())
  act(() => vi.advanceTimersByTime(1000))
  expect(onConfirm).not.toHaveBeenCalled()
  expect(onClickInstead).not.toHaveBeenCalled()
  expect(hint()).toBe('Hold to delete the note')
})

it('stops without a word when the press slides off it', () => {
  act(() => pointer('pointerdown'))
  act(() => pointer('pointerout'))
  act(() => vi.advanceTimersByTime(1000))
  expect(onConfirm).not.toHaveBeenCalled()
  expect(hint()).toBe('')
})

it('takes a tap on a touchscreen, which leaves it before the click, as a short press', () => {
  act(() => pointer('pointerdown'))
  act(() => vi.advanceTimersByTime(200))
  act(() => pointer('pointerup'))
  act(() => pointer('pointerout'))
  act(() => button().click())
  expect(onConfirm).not.toHaveBeenCalled()
  expect(onClickInstead).not.toHaveBeenCalled()
  expect(hint()).toBe('Hold to delete the note')
})

it('goes ahead once when held on a touchscreen', () => {
  act(() => pointer('pointerdown'))
  act(() => vi.advanceTimersByTime(900))
  act(() => pointer('pointerup'))
  act(() => pointer('pointerout'))
  act(() => button().click())
  expect(onConfirm).toHaveBeenCalledOnce()
  expect(onClickInstead).not.toHaveBeenCalled()
})

it('hands on a later click when a touch ended with none of its own', () => {
  act(() => pointer('pointerdown'))
  act(() => vi.advanceTimersByTime(900))
  act(() => pointer('pointerup'))
  act(() => pointer('pointerout'))
  // No click (a long press, or a finger slid off): later, a screen reader's.
  act(() => vi.advanceTimersByTime(5000))
  act(() => button().click())
  expect(onConfirm).toHaveBeenCalledOnce()
  expect(onClickInstead).toHaveBeenCalledOnce()
})

it('is held with Enter or Space as well', () => {
  act(() => key('keydown', 'Enter'))
  act(() => vi.advanceTimersByTime(900))
  act(() => key('keyup', 'Enter'))
  expect(onConfirm).toHaveBeenCalledOnce()
  expect(onClickInstead).not.toHaveBeenCalled()
})

it('hands a click with no press (a screen reader’s) to onClickInstead', () => {
  act(() => button().click())
  expect(onClickInstead).toHaveBeenCalledOnce()
  expect(onConfirm).not.toHaveBeenCalled()
})
