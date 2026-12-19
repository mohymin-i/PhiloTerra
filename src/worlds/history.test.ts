import { describe, expect, it } from 'vitest'
import { erode } from './erosion'
import { icosphere } from './grid'
import { FRAME_COUNT, HISTORY_MYR, history, startHistory, step, type Frame } from './history'
import { DEFAULT_PARAMS, type WorldParams } from './params'
import { BOUNDARY, CRUST, buildWorld } from './tectonics'

const grid = icosphere(5)
const params: WorldParams = { seed: 'Cthonia', ...DEFAULT_PARAMS }
const world = buildWorld(params, grid)
const frames: Frame[] = [...history(world)]
const first = frames[0]
const last = frames[frames.length - 1]

const continentalShare = (f: Frame) => f.crust.reduce((s, c) => s + c, 0) / f.crust.length

describe('a world history', () => {
  it('runs from 500 million years ago to now, a frame every 10 million years', () => {
    expect(frames).toHaveLength(FRAME_COUNT)
    expect(first.ma).toBe(HISTORY_MYR)
    expect(last.ma).toBe(0)
    frames.forEach((f, i) => i && expect(f.ma).toBe(frames[i - 1].ma - 10))
  })

  it('is deterministic', () => {
    const again = [...history(buildWorld(params, grid))]
    expect(again[FRAME_COUNT - 1].elevation).toEqual(last.elevation)
  })

  it('moves the plates', () => {
    let changed = 0
    for (let i = 0; i < grid.count; i++) if (first.crust[i] !== last.crust[i]) changed++
    // Continents have drifted: a good share of the surface has changed crust.
    expect(changed / grid.count).toBeGreaterThan(0.1)
  })

  it('keeps continents roughly the same size', () => {
    const before = continentalShare(first)
    const after = continentalShare(last)
    expect(after).toBeGreaterThan(before * 0.6)
    expect(after).toBeLessThan(before * 1.4)
  })

  it('keeps the chosen share of the surface under water in every frame', () => {
    for (const f of frames) {
      const wet = f.elevation.filter((e) => e < 0).length / grid.count
      expect(wet).toBeCloseTo(params.waterPct / 100, 1)
    }
  })

  it('recycles ocean floor about as fast as Earth does', () => {
    // Earth's ocean floor averages 64 Myr old (Seton et al. 2020), and very little
    // is over 200 (Müller et al. 2008): it forms at ridges and sinks at trenches.
    const ages: number[] = []
    for (let i = 0; i < grid.count; i++) {
      if (last.crust[i] === CRUST.oceanic) ages.push(last.ageMyr[i])
    }
    ages.sort((x, y) => x - y)
    const mean = ages.reduce((sum, a) => sum + a, 0) / ages.length
    expect(mean).toBeGreaterThan(30)
    expect(mean).toBeLessThan(150)
    expect(ages[Math.floor(ages.length * 0.9)]).toBeLessThan(300)
  })

  it('makes ocean floor youngest where plates part (mid-ocean ridges)', () => {
    const ridge: number[] = []
    const ocean: number[] = []
    for (let i = 0; i < grid.count; i++) {
      if (last.crust[i] !== CRUST.oceanic) continue
      ocean.push(last.ageMyr[i])
      if (last.boundary[i] === BOUNDARY.divergent) ridge.push(last.ageMyr[i])
    }
    const median = (v: number[]) => v.sort((x, y) => x - y)[v.length >> 1]
    expect(ridge.length).toBeGreaterThan(0)
    expect(median(ridge)).toBeLessThan(median(ocean))
  })

  it('keeps plates moving at Earth-like speeds, and about as many', () => {
    const speeds = last.plates
      .filter((_, i) => last.plate.includes(i))
      .map((p) => p.omega * world.radiusKm)
    expect(Math.max(...speeds)).toBeLessThanOrEqual(121)
    expect(Math.max(...speeds)).toBeGreaterThan(30)
    // The number picked is of plates over 1% of the surface (Earth has 11);
    // smaller ones come on top.
    const area = new Map<number, number>()
    for (const p of last.plate) area.set(p, (area.get(p) ?? 0) + 1)
    const big = [...area.values()].filter((a) => a >= grid.count / 100).length
    expect(big).toBeGreaterThanOrEqual(params.plates / 2)
    expect(big).toBeLessThanOrEqual(params.plates * 1.5)
  })

  it('keeps each plate in one piece', () => {
    const seen = new Uint8Array(grid.count)
    const largest = new Map<number, number>()
    for (let s = 0; s < grid.count; s++) {
      if (seen[s]) continue
      const cells = [s]
      seen[s] = 1
      for (let i = 0; i < cells.length; i++) {
        for (let k = grid.offsets[cells[i]]; k < grid.offsets[cells[i] + 1]; k++) {
          const n = grid.neighbors[k]
          if (seen[n] || last.plate[n] !== last.plate[s]) continue
          seen[n] = 1
          cells.push(n)
        }
      }
      largest.set(last.plate[s], Math.max(largest.get(last.plate[s]) ?? 0, cells.length))
    }
    const whole = [...largest.values()].reduce((sum, n) => sum + n, 0)
    expect(1 - whole / grid.count).toBeLessThan(0.02)
  })

  it('moves continents about as fast as Earth’s, and slower than ocean floor', () => {
    // Continents: typically ~3 cm a year (root mean square) over the last
    // 200 Myr; ocean floor 2–3 times as fast (Zahirovic et al. 2015).
    const recent = frames.filter((f) => f.ma <= 200)
    const rms = (crust: number) => {
      let mean = 0
      for (const f of recent) {
        let sum = 0
        let n = 0
        for (let c = 0; c < grid.count; c++) {
          if (f.crust[c] !== crust) continue
          const { pole, omega } = f.plates[f.plate[c]]
          const [x, y, z] = grid.xyz.subarray(3 * c, 3 * c + 3)
          const v = Math.hypot(
            pole[1] * z - pole[2] * y,
            pole[2] * x - pole[0] * z,
            pole[0] * y - pole[1] * x,
          )
          sum += (v * omega * world.radiusKm) ** 2
          n++
        }
        mean += Math.sqrt(sum / n) / recent.length
      }
      return mean
    }
    const land = rms(CRUST.continental)
    expect(land).toBeGreaterThan(30 / 2)
    expect(land).toBeLessThan(30 * 2)
    expect(rms(CRUST.oceanic)).toBeGreaterThan(land)
  })

  it('gives the land Earth’s spread of heights, as rivers wear down what plates push up', () => {
    // Earth without its ice sheets at about this grid's scale (ETOPO,
    // averaged over ~1°): mean 646 m, 19.5% of land above 1 km, 5.2% above 2 km.
    const land = Array.from(last.elevation).filter((e) => e > 0)
    const above = (h: number) => land.filter((e) => e > h).length / land.length
    const mean = land.reduce((sum, e) => sum + e, 0) / land.length
    expect(mean).toBeGreaterThan(646 / 1.5)
    expect(mean).toBeLessThan(646 * 1.5)
    expect(above(1000)).toBeGreaterThan(0.195 / 1.5)
    expect(above(1000)).toBeLessThan(0.195 * 1.5)
    expect(above(2000)).toBeGreaterThan(0.052 / 2)
    expect(above(2000)).toBeLessThan(0.052 * 2)
  })

  it('drowns the continents’ stretched edges, not their interiors, as on Earth', () => {
    // Water not joined to the ocean: Earth's ETOPO heights on this grid give
    // 0.4% of the surface (the Caspian, the Black Sea and a few others).
    const wet = (c: number) => last.elevation[c] <= 0
    const basin = new Int32Array(grid.count).fill(-1)
    const sizes: number[] = []
    for (let s = 0; s < grid.count; s++) {
      if (!wet(s) || basin[s] >= 0) continue
      const stack = [s]
      basin[s] = sizes.length
      let size = 0
      while (stack.length) {
        const c = stack.pop()!
        size++
        for (let k = grid.offsets[c]; k < grid.offsets[c + 1]; k++) {
          const n = grid.neighbors[k]
          if (!wet(n) || basin[n] >= 0) continue
          basin[n] = sizes.length
          stack.push(n)
        }
      }
      sizes.push(size)
    }
    const enclosed = sizes.reduce((sum, s) => sum + s, 0) - Math.max(...sizes)
    expect(enclosed / grid.count).toBeLessThan(0.004 * 2.5)
    // With the drowned continent at the margins, sea level leaves mid-ocean
    // ridges about 2.6 km deep, as on Earth (Stein & Stein 1992).
    let ridge = 0
    let young = 0
    for (let c = 0; c < grid.count; c++) {
      if (last.crust[c] !== CRUST.oceanic || last.ageMyr[c] >= 10) continue
      ridge -= last.elevation[c]
      young++
    }
    expect(ridge / young).toBeGreaterThan(2600 / 1.25)
    expect(ridge / young).toBeLessThan(2600 * 1.25)
  })

  it('sends sediment to the sea about as fast as Earth’s rivers did before people', () => {
    // ~14 Gt a year (Syvitski et al. 2005), of rock at ~2.7 t/m³.
    const { toSeaRate } = erode(grid, last.elevation, last.crust, world.radiusKm, 5)
    const gigatonnes = (toSeaRate * 2.7e3) / 1e12
    expect(gigatonnes).toBeGreaterThan(14 / 2)
    expect(gigatonnes).toBeLessThan(14 * 2)
  })

  it('builds hotspot volcanoes about as high as Earth’s', () => {
    // On the grid worlds use, as a cell's average. A dozen of Earth's at sea
    // (Hawaii, Iceland, Réunion …) stand 2.0 km above the sea floor around
    // them on average in ETOPO, 1 km of it swell; Hawaii's, the highest, 3.65
    // without it, and Ethiopia's, the highest on land, 0.87.
    const atSea: number[] = []
    for (const seed of ['Cthonia', 'Thadris', 'Veln']) {
      const sim = startHistory(buildWorld({ ...params, seed }, icosphere(6)))
      for (let s = 0; s < 20; s++) step(sim)
      for (const h of sim.hotspots) {
        expect(sim.volcanic[h]).toBeGreaterThan(100)
        if (sim.crust[h] === CRUST.oceanic) atSea.push(sim.volcanic[h])
      }
    }
    const mean = atSea.reduce((a, b) => a + b, 0) / atSea.length
    expect(atSea.length).toBeGreaterThan(5)
    expect(mean).toBeGreaterThan(1000 / 2)
    expect(mean).toBeLessThan(1000 * 2)
    expect(Math.max(...atSea)).toBeLessThanOrEqual(3650)
  }, 30_000)

  it('holds a small planet still and grows tall volcanoes on it', () => {
    const small = buildWorld({ ...params, radiusEarths: 0.5 }, grid)
    const sim = startHistory(small)
    const plate = sim.crust.slice()
    for (let s = 0; s < 40; s++) step(sim)
    expect(sim.crust).toEqual(plate)
    const tallest = Math.max(...sim.hotspots.map((h) => sim.volcanic[h]))
    expect(tallest).toBeGreaterThan(8000)
  })
})
