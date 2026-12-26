import { describe, expect, it } from 'vitest'
import { BORDERS_END, BORDERS_START, periodFor } from '../../data/borders'
import { HISTORICAL_MIN_YEAR } from '../../time/time'
import { layerSupports } from '../types'
import { bordersLayer } from './index'
import { BEFORE_BORDERS } from './useBorders'

describe('borders before the first maps', () => {
  it('stay on, so today’s borders are never shown for prehistory', () => {
    expect(periodFor(BORDERS_START - 1)).toBeNull()
    expect(layerSupports(bordersLayer, BORDERS_START - 1)).toBe(true)
    expect(layerSupports(bordersLayer, HISTORICAL_MIN_YEAR)).toBe(true)
  })

  it('leave deep time and the present to other maps', () => {
    expect(layerSupports(bordersLayer, HISTORICAL_MIN_YEAR - 1)).toBe(false)
    expect(layerSupports(bordersLayer, BORDERS_END)).toBe(false)
  })

  it('say when the maps begin', () => {
    expect(BEFORE_BORDERS).toContain('3400 BCE')
  })
})
