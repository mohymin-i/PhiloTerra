// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Dialog } from './Dialog'

// React needs this to run act() outside a test framework it knows.
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let container: HTMLDivElement
let root: Root
const onClose = vi.fn()

beforeEach(() => {
  // jsdom has <dialog> but not its modal methods.
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.open = true
  }
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.open = false
  }
  onClose.mockReset()
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  act(() =>
    root.render(
      <Dialog open title="Settings" onClose={onClose}>
        Body
      </Dialog>,
    ),
  )
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
})

const dialog = () => container.querySelector('dialog')!

it('asks its owner to close it on Escape', () => {
  const cancel = new Event('cancel', { cancelable: true })
  act(() => {
    dialog().dispatchEvent(cancel)
  })
  expect(cancel.defaultPrevented).toBe(true)
  expect(onClose).toHaveBeenCalledOnce()
})

it('tells its owner when the browser closes it without asking', () => {
  act(() => {
    dialog().close()
    dialog().dispatchEvent(new Event('close'))
  })
  expect(onClose).toHaveBeenCalledOnce()
})

it('keeps quiet if it is open again by the time the close arrives', () => {
  act(() => {
    dialog().dispatchEvent(new Event('close'))
  })
  expect(onClose).not.toHaveBeenCalled()
})

it('keeps quiet when closed on its way out', () => {
  const gone = dialog()
  act(() => root.render(null))
  gone.dispatchEvent(new Event('close'))
  expect(onClose).not.toHaveBeenCalled()
})
