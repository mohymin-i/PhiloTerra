import { describe, expect, it } from 'vitest'
import { coveredBy, revealOffset } from './freeArea'

describe('coveredBy', () => {
  it('leaves the map between the top bar and a place panel on the time slider', () => {
    // 360×740: the panel may grow to 296 px, however short it is while loading.
    const padding = coveredBy(
      { width: 360, height: 740 },
      { bottom: 102 },
      { top: 585 },
      { left: 12, bottom: 577 },
      296,
    )
    expect(padding).toEqual({ top: 102, right: 0, bottom: 740 - 281, left: 0 })
  })

  it('leaves the map beside a place panel at the side, above the time slider', () => {
    const padding = coveredBy(
      { width: 1280, height: 800 },
      { bottom: 52 },
      { top: 657 },
      { left: 908, bottom: 608 },
      null,
    )
    expect(padding).toEqual({ top: 52, right: 372, bottom: 143, left: 0 })
  })
})

describe('revealOffset', () => {
  const map = { width: 1280, height: 800 }
  const covered = { top: 52, right: 372, bottom: 150, left: 0 }

  it('leaves a point in the free area where it is', () => {
    expect(revealOffset({ x: 500, y: 400 }, map, covered)).toEqual([0, 0])
  })

  it('pans a point under the side panel out from under it', () => {
    // Free area ends at 1280 - 372 = 908; 48 px in from there is 860.
    expect(revealOffset({ x: 1100, y: 400 }, map, covered)).toEqual([240, 0])
  })

  it('pans a point under the time slider or top bar up or down', () => {
    expect(revealOffset({ x: 500, y: 700 }, map, covered)).toEqual([0, 700 - (800 - 150 - 48)])
    expect(revealOffset({ x: 500, y: 60 }, map, covered)).toEqual([0, 60 - (52 + 48)])
  })

  it("doesn't move the map when the free area is too small to aim at", () => {
    expect(revealOffset({ x: 100, y: 100 }, { width: 300, height: 200 }, covered)).toEqual([0, 0])
  })
})
