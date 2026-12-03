import { describe, expect, it } from 'vitest'
import { coveredBy } from './freeArea'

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
