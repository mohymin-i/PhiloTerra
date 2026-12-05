import { describe, expect, it } from 'vitest'
import { landscape, periodAt, snapMa } from './deepTime'

describe('deep time', () => {
  it('snaps times to steps finer than the plates move across a 1° map', () => {
    expect(snapMa(0.01)).toBe(0)
    expect(snapMa(6.44)).toBe(6.4)
    expect(snapMa(66.2)).toBe(66)
    expect(snapMa(66.3)).toBe(66.5)
    expect(snapMa(252.4)).toBe(252)
    expect(snapMa(4000)).toBe(540)
  })

  it('names the geologic period', () => {
    expect(periodAt(66.5)?.name).toBe('Cretaceous')
    expect(periodAt(65.9)?.name).toBe('Paleogene')
    expect(periodAt(150)?.name).toBe('Jurassic')
    expect(periodAt(1)?.name).toBe('Quaternary')
    expect(periodAt(540)?.name).toBe('Ediacaran')
    expect(periodAt(700)).toBeNull()
  })

  it('reads a height as a landscape, with the shelf break at 200 m', () => {
    expect(landscape(-4200)).toBe('the deep ocean')
    expect(landscape(-800)).toBe('a sea')
    expect(landscape(-60)).toBe('a shallow sea')
    expect(landscape(40)).toBe('low-lying land')
    expect(landscape(600)).toBe('uplands')
    expect(landscape(2500)).toBe('mountains')
  })
})
