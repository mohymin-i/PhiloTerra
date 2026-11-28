import { describe, expect, it } from 'vitest'
import { DEEP_TIME_RELEASED } from '../features'
import { readUrlState, targetFromHash, writeUrlState } from './url'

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

  const deepTimeHash = writeUrlState({
    view: { lat: 0, lon: 0, zoom: 1 },
    place: null,
    year: 1950 - 66e6,
    timeMode: 'geologic',
    activeLayers: [],
  })

  it.runIf(DEEP_TIME_RELEASED)('keeps geologic years and an empty place', () => {
    const back = readUrlState(deepTimeHash)
    expect(back.place).toBeUndefined()
    expect(back.year).toBe(1950 - 66e6)
    expect(back.timeMode).toBe('geologic')
  })

  it.skipIf(DEEP_TIME_RELEASED)(
    'ignores the moment of a deep-time link while it is shelved',
    () => {
      const back = readUrlState(deepTimeHash)
      expect(back.place).toBeUndefined()
      expect(back.year).toBeUndefined()
      expect(back.timeMode).toBeUndefined()
      expect(readUrlState('#t=-12000&m=h').year).toBeUndefined()
      expect(readUrlState('#t=-9000&m=h').year).toBe(-9000)
    },
  )

  it('keeps the time of day to within a minute', () => {
    const year = 2026.123456789
    const back = readUrlState(
      writeUrlState({
        view: { lat: 0, lon: 0, zoom: 1 },
        place: null,
        year,
        timeMode: 'historical',
        activeLayers: ['sky'],
      }),
    ).year!
    expect(Math.abs(back - year) * 365.25 * 24 * 60).toBeLessThan(1)
  })

  it('turns a shared hash into a jump target that keeps what the link leaves out', () => {
    const current = { lat: 1, lon: 2, zoom: 3 }
    expect(targetFromHash('#p=41.9,12.5&t=-43', current)).toEqual({
      view: current,
      place: { lat: 41.9, lon: 12.5 },
      year: -43,
    })
  })

  it('ignores malformed values', () => {
    expect(readUrlState('#v=abc&p=1&t=x&m=z')).toEqual({})
  })

  it('keeps an empty layer list, which is not the same as the defaults', () => {
    const hash = writeUrlState({
      view: { lat: 0, lon: 0, zoom: 1 },
      place: null,
      year: 2000,
      timeMode: 'historical',
      activeLayers: [],
    })
    expect(readUrlState(hash).activeLayers).toEqual([])
    expect(readUrlState('#v=0,0,1').activeLayers).toBeUndefined()
  })

  it('drops latitudes the map would throw on, and wraps longitudes', () => {
    expect(readUrlState('#v=95,0,1&p=-120,10')).toEqual({})
    expect(readUrlState('#p=10,190').place).toEqual({ lat: 10, lon: -170 })
  })
})
