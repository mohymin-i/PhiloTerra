// @vitest-environment jsdom
import { act, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { formatInUnit } from '../../lib/units'
import { BarChart } from './BarChart'
import { LineChart } from './LineChart'

// React needs this to run act() outside a test framework it knows.
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

// jsdom has no layout, so nothing to observe: charts keep their usual width.
vi.stubGlobal(
  'ResizeObserver',
  class {
    observe() {}
    disconnect() {}
  },
)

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

/** The labels beside the chart's gridlines. */
function axis(chart: ReactNode) {
  act(() => root.render(chart))
  return [...container.querySelectorAll('line.grid + text')].map((t) => t.textContent)
}

it('label a narrow span of temperatures exactly', () => {
  // Singapore's yearly means: with whole degrees the axis read 27, 27, 28, 28, 29.
  const chart = (
    <LineChart
      label="Temperature"
      x={[1991, 2020, 2050]}
      series={[{ name: 'Mean', color: 'red', values: [26.7, 27.6, 28.9] }]}
      formatX={String}
      formatY={(v, decimals) => formatInUnit(v, '°C', decimals)}
    />
  )
  expect(axis(chart)).toEqual(
    ['26.0°C', '27.0°C', '28.0°C', '29.0°C'].map((l) => l.replace('.0', '')),
  )
})

it('label half degrees as half degrees', () => {
  const chart = (
    <LineChart
      label="Temperature"
      x={[1991, 2020, 2050]}
      series={[{ name: 'Mean', color: 'red', values: [27.1, 27.6, 28.9] }]}
      formatX={String}
      formatY={(v, decimals) => formatInUnit(v, '°C', decimals)}
    />
  )
  expect(axis(chart)).toEqual(['27.0°C', '27.5°C', '28.0°C', '28.5°C', '29.0°C'])
})

it('label the rain of a desert without saying the same twice', () => {
  const chart = (
    <BarChart
      label="Rain"
      labels={['Jan', 'Feb', 'Mar']}
      values={[1, 0, 0]}
      color="blue"
      formatY={(v, decimals) => formatInUnit(v, 'mm', decimals)}
    />
  )
  const labels = axis(chart)
  expect(labels).toEqual(['0.0 mm', '0.5 mm', '1.0 mm'])
  // The bar's own label stays as short as its value is known.
  act(() => {
    container.querySelector('rect')!.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }))
  })
  expect(container.querySelector('.chart-tooltip strong')!.textContent).toBe('1 mm')
})
