// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { readUrlState } from '../state/url'
import { useBanner } from './banner'
import { MOMENTS } from './moments'
import { followRandomLink, randomMoment } from './randomLink'

describe('the random link', () => {
  afterEach(() => {
    window.location.hash = ''
    useBanner.getState().clear()
  })

  it('leads to every moment, at its place and time', () => {
    MOMENTS.forEach((m, i) => {
      const { moment, hash } = randomMoment(() => (i + 0.5) / MOMENTS.length)
      expect(moment).toBe(m)
      const state = readUrlState(hash)
      expect(state.place!.lat).toBeCloseTo(m.lat, 4)
      expect(state.year).toBeCloseTo(m.when, 0)
      expect(state.activeLayers).toEqual(m.layers)
    })
  })

  it('is exchanged for a moment’s own link, and says which', () => {
    window.location.hash = '#random'
    followRandomLink()
    const { banner } = useBanner.getState()
    const moment = MOMENTS.find((m) => m.title === banner!.title)!
    expect(readUrlState(window.location.hash).place!.lon).toBeCloseTo(moment.lon, 4)
  })

  it('leaves other links alone', () => {
    window.location.hash = '#t=1492'
    followRandomLink()
    expect(window.location.hash).toBe('#t=1492')
    expect(useBanner.getState().banner).toBeNull()
  })
})
