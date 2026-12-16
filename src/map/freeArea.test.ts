import { describe, expect, it } from 'vitest'
import {
  coveredBy,
  freeSide,
  globeRadius,
  refitZoom,
  revealOffset,
  zoomForRadius,
} from './freeArea'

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

  it('leaves the map between the top bar and the time slider (with the hint) while no place is open', () => {
    const padding = coveredBy(
      { width: 1280, height: 800 },
      { bottom: 52 },
      { top: 618 },
      null,
      null,
    )
    expect(padding).toEqual({ top: 52, right: 0, bottom: 182, left: 0 })
  })
})

/** MapLibre's default field of view, in degrees. */
const FOV = 36.87

describe('globeRadius', () => {
  it('matches the Earth MapLibre 6 draws', () => {
    // Measured on screen: 1104 × 692 px, zoom 1.5, centred on 20° N.
    expect(Math.abs(globeRadius(1.5, 20, 692, FOV) - 202)).toBeLessThan(1)
    // 1280 × 800 px, zoom 1.655.
    expect(Math.abs(globeRadius(1.655, 20, 800, FOV) - 226)).toBeLessThan(1)
  })

  it('grows with the latitude of the view, as MapLibre keeps web Mercator scale at the centre', () => {
    expect(globeRadius(1, 60, 800, FOV)).toBeGreaterThan(globeRadius(1, 0, 800, FOV))
  })

  it('is turned round by zoomForRadius', () => {
    for (const [zoom, lat, height] of [
      [-0.5, 0, 390],
      [1.5, 20, 692],
      [3, -70, 1440],
    ]) {
      expect(zoomForRadius(globeRadius(zoom, lat, height, FOV), lat, height, FOV)).toBeCloseTo(
        zoom,
        9,
      )
    }
  })
})

describe('refitZoom', () => {
  const desktop = {
    map: { width: 1280, height: 800 },
    padding: { top: 52, right: 0, bottom: 182, left: 0 },
  }
  const phone = {
    map: { width: 390, height: 844 },
    padding: { top: 100, right: 0, bottom: 240, left: 0 },
  }

  it('keeps the whole Earth filling as much of the free map on a new screen', () => {
    const view = {
      zoom: zoomForRadius(0.3 * freeSide(desktop.map, desktop.padding), 20, 800, FOV),
      lat: 20,
    }
    const zoom = refitZoom(view, FOV, desktop, phone)!
    const share = (2 * globeRadius(zoom, 20, 844, FOV)) / freeSide(phone.map, phone.padding)
    expect(share).toBeCloseTo(0.6, 9)
  })

  it('leaves a nearer view as near', () => {
    expect(refitZoom({ zoom: 4, lat: 20 }, FOV, desktop, phone)).toBeNull()
  })

  it('leaves the zoom alone when the free map is the same', () => {
    expect(refitZoom({ zoom: 1, lat: 20 }, FOV, desktop, desktop)).toBeNull()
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
