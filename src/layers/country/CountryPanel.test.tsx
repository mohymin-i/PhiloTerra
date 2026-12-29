// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Point } from '../../data/culture'
import { CountryPanel } from './CountryPanel'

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

const { series } = vi.hoisted(() => ({ series: {} as Record<string, unknown> }))
vi.mock('../../lib/geocode', () => ({
  reverseGeocodeDetails: async () => ({ countryCode: 'XX' }),
}))
vi.mock('../../data/culture', async (actual) => ({
  ...(await actual<typeof import('../../data/culture')>()),
  countryFacts: async () => null,
  indicatorSeries: async (_: string, what: string) => series[what],
}))

const years = (from: number, to: number, value: number): Point[] =>
  Array.from({ length: to - from + 1 }, (_, i) => ({ year: from + i, value: value + i }))

let container: HTMLDivElement
let root: Root
beforeEach(() => {
  Object.assign(series, {
    population: years(1960, 2025, 1_000_000),
    lifeExpectancy: years(1960, 2023, 10),
    gdpPerCapita: years(1960, 2024, 500),
  })
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})
afterEach(() => {
  act(() => root.unmount())
  container.remove()
})

/** The heading over the figures, and what is said of life expectancy. */
async function figures(lat: number, year: number) {
  await act(async () => root.render(<CountryPanel place={{ lat, lon: 0 }} year={year} />))
  await expect.poll(() => container.querySelector('dd')).not.toBeNull()
  const life = [...container.querySelectorAll('dt')].find(
    (d) => d.textContent === 'Life expectancy',
  )
  return [
    [...container.querySelectorAll('h4')].at(-1)!.textContent,
    life!.nextElementSibling!.textContent,
  ]
}

it('says which year a life expectancy is from when it is older than the heading', async () => {
  expect(await figures(1, 2026.9)).toEqual(['In 2025', '73.0 years · in 2023'])
})

it('leaves the year out when it is the heading’s', async () => {
  expect(await figures(2, 2000.5)).toEqual(['In 2000', '50.0 years'])
  expect(await figures(3, 1900)).toEqual(['In 1960 (World Bank data starts then)', '10.0 years'])
})
