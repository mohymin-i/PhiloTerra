// @vitest-environment jsdom
import type { Map as MlMap } from 'maplibre-gl'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { addKeyboardPick } from './keyboardPick'

const centre = { lat: 41.9, lng: 12.5 }
let container: HTMLDivElement
let canvas: HTMLCanvasElement
let stop: () => void
const pick = vi.fn()

beforeEach(() => {
  pick.mockReset()
  container = document.createElement('div')
  canvas = document.createElement('canvas')
  canvas.tabIndex = 0
  container.append(canvas)
  document.body.append(container)
  const map = {
    getCanvas: () => canvas,
    getContainer: () => container,
    getCenter: () => centre,
    project: () => ({ x: 300, y: 200 }),
    on: vi.fn(),
    off: vi.fn(),
  }
  stop = addKeyboardPick(map as unknown as MlMap, pick)
})

afterEach(() => container.remove())

const press = (key: string) =>
  canvas.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))

it('picks the place in the middle of the map on Enter, and only on Enter', () => {
  press('ArrowLeft')
  expect(pick).not.toHaveBeenCalled()
  press('Enter')
  expect(pick).toHaveBeenCalledExactlyOnceWith(centre)
})

it('says how, and clears up after itself', () => {
  const help = document.getElementById(canvas.getAttribute('aria-describedby')!)
  expect(help!.textContent).toContain('Enter picks the place')
  stop()
  press('Enter')
  expect(pick).not.toHaveBeenCalled()
  expect(container.children).toHaveLength(1)
})
