import { describe, expect, it } from 'vitest'
import { icosphere } from './grid'
import { evaporatedShare, hydrology, openSea } from './hydrology'
import { CRUST } from './tectonics'

const grid = icosphere(5)
const deg = (rad: number) => (rad * 180) / Math.PI
/** Degrees from a point on the equator at longitude `lon`. */
const from = (c: number, lon: number) => {
  const r = (lon * Math.PI) / 180
  const dot = grid.xyz[3 * c] * Math.cos(r) + grid.xyz[3 * c + 1] * Math.sin(r)
  return deg(Math.acos(Math.min(1, dot)))
}

// A round continent 80° across, sloping from 2 km in the middle to the
// coast, with a bowl 16° across on its eastern side: its floor is near
// 300 m, and it spills over its eastern rim at about 700 m.
const inHollow = (c: number) => from(c, 18) < 8
const elevation = new Int16Array(grid.count)
for (let c = 0; c < grid.count; c++) {
  const r = from(c, 0)
  const bowl = inHollow(c) ? 900 * (1 - from(c, 18) / 8) : 0
  elevation[c] = r >= 40 ? -3000 : Math.round(2000 * (1 - r / 40) + 20 - bowl)
}
const uniform = (v: number) => new Float32Array(grid.count).fill(v)
const radiusKm = 6371

describe('the water balance', () => {
  it('evaporates almost all the rain where it is dry, and little where it is wet and cool', () => {
    expect(evaporatedShare(4000, 200)).toBeGreaterThan(0.95)
    expect(evaporatedShare(200, 2000)).toBeLessThan(0.15)
    // Budyko's curve: at φ = 1 about 70% goes back to the air.
    expect(evaporatedShare(1000, 1000)).toBeCloseTo(0.7, 1)
  })

  it('sends more of the rain to the rivers where no plants grow', () => {
    for (const [potential, rain] of [
      [2000, 200],
      [1000, 1000],
      [300, 2000],
    ]) {
      const bare = evaporatedShare(potential, rain, false)
      expect(bare).toBeGreaterThan(0)
      expect(bare).toBeLessThan(evaporatedShare(potential, rain))
    }
    // Li et al. (2013), ω = 1.16 on bare ground: 2 − 2^(1/1.16) at φ = 1.
    expect(evaporatedShare(1000, 1000, false)).toBeCloseTo(0.18, 2)
  })

  it('never evaporates more than the rain or than the air could take', () => {
    for (const [potential, rain] of [
      [100, 1000],
      [1000, 100],
      [800, 900],
    ]) {
      const e = rain * evaporatedShare(potential, rain)
      expect(e).toBeLessThanOrEqual(Math.min(rain, potential) + 1e-9)
    }
  })
})

describe('rivers and lakes', () => {
  const wet = hydrology(grid, elevation, uniform(1500), uniform(600), radiusKm)
  const dry = hydrology(grid, elevation, uniform(500), uniform(1500), radiusKm)

  it('fills a hollow in a wet climate into a lake that overflows', () => {
    for (let c = 0; c < grid.count; c++) {
      if (inHollow(c) && elevation[c] < 700) expect(wet.lake[c]).toBe(1)
    }
  })

  it('leaves a smaller salt lake with no outlet in a dry one', () => {
    let hollow = 0
    let salt = 0
    for (let c = 0; c < grid.count; c++) {
      if (!inHollow(c)) continue
      hollow++
      if (dry.lake[c] === 2) salt++
      expect(dry.lake[c]).not.toBe(1)
    }
    expect(salt).toBeGreaterThan(0)
    expect(salt).toBeLessThan(hollow / 2)
  })

  it('carries all the runoff to the sea, less what lakes evaporate', () => {
    let toSea = 0
    for (let c = 0; c < grid.count; c++) {
      const d = wet.downstream[c]
      if (elevation[c] > 0 && d >= 0 && elevation[d] <= 0) toSea += wet.discharge[c]
    }
    expect(toSea).toBeLessThan(wet.totalRunoff)
    expect(toSea).toBeGreaterThan(0.9 * wet.totalRunoff)
  })

  it('grows rivers downstream, and sends water downhill outside the lakes', () => {
    for (let c = 0; c < grid.count; c++) {
      const d = wet.downstream[c]
      if (elevation[c] <= 0 || d < 0 || elevation[d] <= 0 || wet.lake[d]) continue
      expect(wet.discharge[d]).toBeGreaterThanOrEqual(wet.discharge[c])
      if (!wet.lake[c]) expect(elevation[d]).toBeLessThanOrEqual(elevation[c])
    }
  })
})

describe('the open sea', () => {
  // The continent above, ringed by a shelf 100 m deep, with its bowl sunk
  // below sea level, and a walled-in basin of ocean floor to the west.
  const walled = (c: number) => from(c, -18) < 6
  const height = Int16Array.from(elevation, (e, c) =>
    walled(c) ? -2000 : inHollow(c) ? e - 800 : from(c, 0) >= 36 && e > 0 ? -100 : e,
  )
  const crust = Uint8Array.from(height, (_, c) =>
    from(c, 0) >= 40 || walled(c) ? CRUST.oceanic : CRUST.continental,
  )
  const sea = openSea(grid, height, crust)

  it('joins drowned continent to the ocean, and keeps walled-in ocean floor as sea', () => {
    for (let c = 0; c < grid.count; c++) {
      if (from(c, 0) >= 36) expect(sea[c]).toBe(1) // the shelf and the ocean
      if (walled(c)) expect(sea[c]).toBe(1) // like the Black Sea
    }
  })

  it('leaves a basin of continent sunk below sea level as land', () => {
    let below = 0
    for (let c = 0; c < grid.count; c++) {
      if (!inHollow(c) || height[c] > 0) continue
      below++
      expect(sea[c]).toBe(0) // like the Dead Sea's or Death Valley's
    }
    expect(below).toBeGreaterThan(0)
  })
})
