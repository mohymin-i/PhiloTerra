import { describe, expect, it } from 'vitest'
import { icosphere } from './grid'
import { history, type Frame } from './history'
import { DEFAULT_PARAMS } from './params'
import { hardness, MEAN_ROCK, rockFactor, rockName, rockProvinces, ROCKS } from './rocks'
import { buildWorld, CRUST } from './tectonics'

describe('rock', () => {
  it('covers the land in the shares Syvitski & Milliman (2007) give for Earth', () => {
    expect(ROCKS.reduce((sum, r) => sum + r.share, 0)).toBeCloseTo(1, 9)
    const provinces = rockProvinces('Cthonia')
    for (const { factor, share } of ROCKS) {
      const here = provinces.filter((f) => f === factor).length / provinces.length
      expect(Math.abs(here - share)).toBeLessThan(0.02)
    }
    expect(MEAN_ROCK).toBeCloseTo(1.4, 1)
  })

  it('belongs to when the crust formed, and differs from world to world', () => {
    const a = rockProvinces('Cthonia')
    expect(rockProvinces('Cthonia')).toEqual(a)
    expect(rockProvinces('Veln')).not.toEqual(a)
    expect(rockFactor(a, -2000, 0)).toBe(rockFactor(a, -2001, 0))
    // Crust older or younger than any province still has a rock.
    for (const born of [-9000, 9000])
      expect(ROCKS.map((r) => r.factor)).toContain(rockFactor(a, born, 0))
  })

  it('is volcanic under a volcano, whatever lies beneath', () => {
    const provinces = rockProvinces('Cthonia')
    for (let born = -4000; born <= 0; born += 100) expect(rockFactor(provinces, born, 800)).toBe(1)
  })

  it('goes from hard granite to soft sediment', () => {
    expect(hardness(0.5)).toBe(1)
    expect(hardness(2)).toBe(0)
    expect(hardness(1)).toBeGreaterThan(hardness(1.5))
    expect(rockName(0.5)).toMatch(/Granite/)
    expect(rockName(2)).toMatch(/loose sediment/)
    expect(rockName(0)).toBe('Basalt')
  })
})

describe('differential weathering', () => {
  it('leaves hard rock standing above the soft rock beside it', () => {
    const grid = icosphere(5)
    let pairs = 0
    let higher = 0
    let by = 0
    // Four worlds, as one has few provinces.
    for (const seed of ['Cthonia', 'Thadris', 'Veln', 'Orvath']) {
      let last!: Frame
      for (const frame of history(buildWorld({ seed, ...DEFAULT_PARAMS }, grid))) last = frame
      const { elevation, crust, rock } = last
      const isLand = (c: number) => elevation[c] > 0 && crust[c] === CRUST.continental
      for (let c = 0; c < grid.count; c++) {
        if (!isLand(c) || rock[c] > 75) continue
        for (let k = grid.offsets[c]; k < grid.offsets[c + 1]; k++) {
          const n = grid.neighbors[k]
          if (!isLand(n) || rock[n] < 200) continue
          pairs++
          by += elevation[c] - elevation[n]
          if (elevation[c] > elevation[n]) higher++
        }
      }
    }
    expect(pairs).toBeGreaterThan(500)
    expect(higher / pairs).toBeGreaterThan(0.55)
    expect(by / pairs).toBeGreaterThan(50)
  })
})
