import { describe, expect, it } from 'vitest'
import { readUrlState, writeUrlState } from './url'

describe('URL state', () => {
  it('round-trips a full state', () => {
    const state = {
      view: { lat: 41.9, lon: 12.5, zoom: 5 },
      place: { lat: 41.89021, lon: 12.49223 },
      year: -43,
      timeMode: 'historical' as const,
      activeLayers: ['graticule', 'wiki'],
    }
    const back = readUrlState(writeUrlState(state))
    expect(back).toEqual(state)
  })

  it('keeps geologic years and an empty place', () => {
    const hash = writeUrlState({
      view: { lat: 0, lon: 0, zoom: 1 },
      place: null,
      year: 1950 - 66e6,
      timeMode: 'geologic',
      activeLayers: [],
    })
    const back = readUrlState(hash)
    expect(back.place).toBeUndefined()
    expect(back.year).toBe(1950 - 66e6)
    expect(back.timeMode).toBe('geologic')
  })

  it('ignores malformed values', () => {
    expect(readUrlState('#v=abc&p=1&t=x&m=z')).toEqual({})
  })
})
