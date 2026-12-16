import { describe, expect, it } from 'vitest'
import { borders, icosphere, latLonToVector, locate, nearestCell, vectorToLatLon } from './grid'
import { inventName } from './names'
import { fbm, simplexNoise } from './noise'
import { DEFAULT_PARAMS, derive, type WorldParams } from './params'
import { hashSeed, randomUnitVector, seededRandom } from './random'
import { decodeWorld, encodeWorld, worldFromHash } from './url'

const earthLike: WorldParams = { seed: 'Cthonia', ...DEFAULT_PARAMS }

describe('seeded randomness', () => {
  it('repeats for a seed and differs between seeds', () => {
    const a = seededRandom('Cthonia')
    const b = seededRandom('Cthonia')
    const c = seededRandom('Thadris')
    const first = [a(), a(), a()]
    expect([b(), b(), b()]).toEqual(first)
    expect([c(), c(), c()]).not.toEqual(first)
    expect(hashSeed('a')).not.toEqual(hashSeed('b'))
  })

  it('stays in [0, 1) and spreads out', () => {
    const r = seededRandom('spread')
    const values = Array.from({ length: 5000 }, r)
    expect(values.every((v) => v >= 0 && v < 1)).toBe(true)
    const mean = values.reduce((s, v) => s + v, 0) / values.length
    expect(mean).toBeCloseTo(0.5, 1)
  })

  it('draws unit vectors', () => {
    const r = seededRandom('vectors')
    for (let i = 0; i < 100; i++) expect(Math.hypot(...randomUnitVector(r))).toBeCloseTo(1, 12)
  })
})

describe('noise', () => {
  it('is deterministic, bounded and smooth', () => {
    const n = simplexNoise(seededRandom('noise'))
    const m = simplexNoise(seededRandom('noise'))
    let max = 0
    for (let i = 0; i < 2000; i++) {
      const [x, y, z] = [i * 0.37, i * 0.11, i * 0.23]
      const v = n(x, y, z)
      expect(m(x, y, z)).toBe(v)
      max = Math.max(max, Math.abs(v))
      // A tiny step changes the value only a little.
      expect(Math.abs(n(x + 1e-4, y, z) - v)).toBeLessThan(0.01)
    }
    expect(max).toBeLessThanOrEqual(1.05)
    expect(max).toBeGreaterThan(0.5)
  })

  it('keeps fractal sums in range', () => {
    const n = simplexNoise(seededRandom('fbm'))
    for (let i = 0; i < 500; i++) {
      expect(Math.abs(fbm(n, i * 0.3, i * 0.7, i * 0.1, 5))).toBeLessThanOrEqual(1.05)
    }
  })
})

describe('icosphere grid', () => {
  const grid = icosphere(3)

  it('has the cells and neighbours of a geodesic grid', () => {
    expect(grid.count).toBe(10 * 4 ** 3 + 2)
    expect(grid.triangles.length / 3).toBe(20 * 4 ** 3)
    const degrees = Array.from(
      { length: grid.count },
      (_, i) => grid.offsets[i + 1] - grid.offsets[i],
    )
    expect(degrees.filter((d) => d === 5)).toHaveLength(12)
    expect(degrees.filter((d) => d === 6)).toHaveLength(grid.count - 12)
    for (let i = 0; i < 3 * grid.count; i += 3) {
      expect(Math.hypot(grid.xyz[i], grid.xyz[i + 1], grid.xyz[i + 2])).toBeCloseTo(1, 12)
    }
  })

  it('finds the nearest cell from any starting point', () => {
    const r = seededRandom('nearest')
    for (let t = 0; t < 300; t++) {
      const [x, y, z] = randomUnitVector(r)
      let brute = 0
      let best = -2
      for (let i = 0; i < grid.count; i++) {
        const d = grid.xyz[3 * i] * x + grid.xyz[3 * i + 1] * y + grid.xyz[3 * i + 2] * z
        if (d > best) {
          best = d
          brute = i
        }
      }
      expect(nearestCell(grid, x, y, z)).toBe(brute)
      expect(nearestCell(grid, x, y, z, Math.floor(r() * grid.count))).toBe(brute)
    }
  })

  it('places points inside a triangle with weights summing to 1', () => {
    const r = seededRandom('locate')
    for (let t = 0; t < 300; t++) {
      const [x, y, z] = randomUnitVector(r)
      const { weights } = locate(grid, x, y, z, nearestCell(grid, x, y, z))
      expect(weights.every((w) => w >= 0)).toBe(true)
      expect(weights[0] + weights[1] + weights[2]).toBeCloseTo(1, 9)
    }
  })

  it('measures cells’ borders: they fill the sphere, and a steady turning piles nothing up', () => {
    const { flow, mixing, area } = borders(grid)
    expect(area.reduce((s, a) => s + a, 0) / (4 * Math.PI)).toBeCloseTo(1, 2)
    for (let c = 0; c < grid.count; c++) {
      let gathered = 0
      for (let k = grid.offsets[c]; k < grid.offsets[c + 1]; k++) {
        const n = grid.neighbors[k]
        const e = [0, 1, 2].map((i) => grid.xyz[3 * n + i] - grid.xyz[3 * c + i])
        const apart = Math.hypot(...e)
        // The wind halfway along the link, for a planet's air turning about its axis.
        const x = (grid.xyz[3 * n] + grid.xyz[3 * c]) / 2
        const y = (grid.xyz[3 * n + 1] + grid.xyz[3 * c + 1]) / 2
        gathered += (flow[k] * (x * e[1] - y * e[0])) / apart
        expect(mixing[k]).toBeCloseTo(flow[k] / apart, 9)
        // Both cells see the same border.
        let back = grid.offsets[n]
        while (grid.neighbors[back] !== c) back++
        expect(flow[k] * area[c]).toBeCloseTo(flow[back] * area[n], 12)
      }
      // (Taking every cell as a regular hexagon, up to 2.3.)
      expect(Math.abs(gathered)).toBeLessThan(0.02)
    }
  })

  it('converts between latitude/longitude and vectors', () => {
    const p = vectorToLatLon(...latLonToVector(-33.9, 151.2))
    expect(p.lat).toBeCloseTo(-33.9, 9)
    expect(p.lon).toBeCloseTo(151.2, 9)
  })
})

describe('derived physics', () => {
  it('gives Earth its own numbers', () => {
    const d = derive(earthLike)
    expect(d.yearDays).toBeCloseTo(365.25, 1)
    expect(d.gravity).toBeCloseTo(9.81, 2)
    expect(d.meanTemperatureC).toBeGreaterThan(12)
    expect(d.meanTemperatureC).toBeLessThan(17)
    expect(d.habitableZone[0]).toBeLessThan(1)
    expect(d.habitableZone[1]).toBeGreaterThan(1)
    expect(d.tidallyLocked).toBe(false)
    expect(d.tectonics).toBe('plates')
    expect(d.circulationCells).toBe(3)
    expect(d.starApparentSize).toBe(1)
  })

  it('locks a planet close to a red dwarf, and stalls plates on a small one', () => {
    expect(derive({ ...earthLike, star: 'M', distanceAu: 0.15 }).tidallyLocked).toBe(true)
    expect(derive({ ...earthLike, star: 'M', distanceAu: 0.15 }).circulationCells).toBe(1)
    expect(derive({ ...earthLike, radiusEarths: 0.5 }).tectonics).toBe('stagnant-lid')
  })

  it('warms with a brighter star or thicker air, and cools further out', () => {
    const base = derive(earthLike).meanTemperatureC
    expect(derive({ ...earthLike, star: 'F' }).meanTemperatureC).toBeGreaterThan(base)
    expect(derive({ ...earthLike, air: 'thick' }).meanTemperatureC).toBeGreaterThan(base)
    expect(derive({ ...earthLike, distanceAu: 1.5 }).meanTemperatureC).toBeLessThan(base)
  })
})

describe('world links', () => {
  it('round-trip every parameter', () => {
    const p: WorldParams = {
      ...earthLike,
      star: 'K',
      distanceAu: 0.62,
      radiusEarths: 1.25,
      plates: 9,
    }
    const encoded = encodeWorld(p)
    expect(encoded).toBe('1_Cthonia_K_0.62_1.25_24_23.4_71_earth_9')
    expect(decodeWorld(encoded)).toEqual({ params: p })
    expect(worldFromHash(`#v=1,2,3&w=${encoded}`)).toEqual({ params: p })
    expect(worldFromHash('#v=1,2,3')).toBeNull()
  })

  it('refuse what they cannot build, rather than guessing', () => {
    const good = encodeWorld(earthLike).split('_')
    const broken = (i: number, value: string) =>
      decodeWorld(good.map((v, j) => (j === i ? value : v)).join('_'))
    expect(broken(0, '2')).toHaveProperty('error')
    expect(broken(1, '9lives')).toHaveProperty('error')
    expect(broken(1, 'a<b')).toHaveProperty('error')
    expect(broken(2, 'O')).toHaveProperty('error')
    expect(broken(3, '50')).toHaveProperty('error')
    expect(broken(4, '-1')).toHaveProperty('error')
    expect(broken(7, '101')).toHaveProperty('error')
    expect(broken(8, 'none')).toHaveProperty('error')
    expect(broken(9, '7.5')).toHaveProperty('error')
    expect(decodeWorld('1_Cthonia_G')).toHaveProperty('error')
  })
})

describe('names', () => {
  it('are pronounceable, capitalised and valid seeds', () => {
    const r = seededRandom('names')
    for (let i = 0; i < 200; i++) {
      const name = inventName(r)
      expect(name).toMatch(/^[A-Z][a-z]{2,20}$/)
    }
  })
})
