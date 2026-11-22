import { describe, expect, it } from 'vitest'
import { periodAt, snapMa } from './deepTime'

describe('deep time', () => {
  it('snaps times to shared steps', () => {
    expect(snapMa(0.2)).toBe(1)
    expect(snapMa(6.4)).toBe(6)
    expect(snapMa(66)).toBe(65)
    expect(snapMa(68)).toBe(70)
    expect(snapMa(252)).toBe(250)
    expect(snapMa(4000)).toBe(1000)
  })

  it('names the geologic period', () => {
    expect(periodAt(66.5)?.name).toBe('Cretaceous')
    expect(periodAt(65.9)?.name).toBe('Paleogene')
    expect(periodAt(150)?.name).toBe('Jurassic')
    expect(periodAt(1)?.name).toBe('Quaternary')
    expect(periodAt(1200)).toBeNull()
  })
})
