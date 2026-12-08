// @vitest-environment jsdom
import { act, Component, createElement, Suspense, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it, vi } from 'vitest'
import { lazyNamed } from './lazy'

// React needs this to run act() outside a test framework it knows.
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

class Boundary extends Component<{ children?: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? 'failed' : this.props.children
  }
}

afterEach(() => {
  vi.restoreAllMocks()
})

it('downloads a layer afresh after a failed download, so Try again works', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const Sky = () => 'the sky'
  const load = vi
    .fn()
    .mockRejectedValueOnce(new TypeError('Failed to fetch dynamically imported module'))
    .mockResolvedValueOnce({ Sky })
  const LazySky = lazyNamed<object, 'Sky'>(load, 'Sky')
  const container = document.createElement('div')
  const root = createRoot(container)
  // A new key stands for the error boundary's reset.
  const show = (key: number) =>
    root.render(
      createElement(
        Boundary,
        { key },
        createElement(Suspense, { fallback: 'loading' }, createElement(LazySky)),
      ),
    )
  await act(async () => show(1))
  // React may retry the render itself once; either way, a reset now shows the layer.
  await act(async () => show(2))
  expect(container.textContent).toBe('the sky')
  expect(load).toHaveBeenCalledTimes(2)
  act(() => root.unmount())
})
