import { describe, expect, it } from 'vitest'
import { icosphere } from './grid'
import { FRAME_COUNT, HISTORY_MYR, history, startHistory, step, type Frame } from './history'
import { DEFAULT_PARAMS, type WorldParams } from './params'
import { BOUNDARY, CRUST, buildWorld } from './tectonics'

const grid = icosphere(5)
const params: WorldParams = { seed: 'Veloria', ...DEFAULT_PARAMS }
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

  it('makes new ocean floor where plates part', () => {
    let young = 0
    for (let i = 0; i < grid.count; i++) {
      if (last.crust[i] === CRUST.oceanic && last.boundary[i] === BOUNDARY.divergent) {
        if (last.ageMyr[i] <= 10) young++
      }
    }
    expect(young).toBeGreaterThan(20)
  })

  it('builds hotspot volcanoes', () => {
    const sim = startHistory(world)
    for (let s = 0; s < 10; s++) step(sim)
    for (const h of sim.hotspots) expect(sim.volcanic[h]).toBeGreaterThan(1000)
  })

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
