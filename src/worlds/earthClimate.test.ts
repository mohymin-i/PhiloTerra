/**
 * The worlds' climate model run on Earth's own geography (ETOPO heights,
 * public/data/earth) and checked, land cell by land cell, against
 * TerraClimate's 1991–2020 normals (public/data/climate), which the app
 * self-hosts for the real Earth.
 *
 * Known gaps, from these numbers: the model has no monsoons (India and
 * Southeast Asia come out at about a third of their rain) and no
 * subtropical highs over the continents, so interiors and plateaus at
 * 30–50° are about twice as wet as Earth's and deserts too few; high
 * ground is a few degrees too cold.
 */
import { describe, expect, it } from 'vitest'
import { koppen } from './biomes'
import { computeClimate } from './climate'
import { icosphere } from './grid'
import type { Frame } from './history'
import { DEFAULT_PARAMS } from './params'

interface NodeFs {
  readFileSync(path: URL): Uint8Array
  readdirSync(path: URL): string[]
}
// Tests run under Node; the app's types leave Node's out.
const fs = (
  globalThis as unknown as { process: { getBuiltinModule(id: 'node:fs'): NodeFs } }
).process.getBuiltinModule('node:fs')
const data = (path: string) => new URL(`../../public/data/${path}`, import.meta.url)

const grid = icosphere(5)
const deg = (rad: number) => (rad * 180) / Math.PI

// Earth's heights on the grid: ETOPO every 0.25° (Int16, row 0 at 90° N,
// column 0 at 180° W), averaged over a cell's width.
const etopo = new Int16Array(new Uint8Array(fs.readFileSync(data('earth/elevation.bin'))).buffer)
const lat = new Float64Array(grid.count)
const lon = new Float64Array(grid.count)
const elevation = new Int16Array(grid.count)
for (let c = 0; c < grid.count; c++) {
  lat[c] = deg(Math.asin(grid.xyz[3 * c + 2]))
  lon[c] = deg(Math.atan2(grid.xyz[3 * c + 1], grid.xyz[3 * c]))
  const row = Math.round((90 - lat[c]) * 4)
  const col = Math.round((lon[c] + 180) * 4)
  let sum = 0
  for (let dr = -4; dr <= 4; dr++) {
    for (let dc = -4; dc <= 4; dc++) {
      const r = Math.min(720, Math.max(0, row + dr))
      sum += etopo[r * 1441 + ((((col + dc) % 1440) + 1440) % 1440)]
    }
  }
  elevation[c] = Math.round(sum / 81)
}
const climate = computeClimate({ elevation } as Frame, grid, { seed: 'Earth', ...DEFAULT_PARAMS })

// TerraClimate on its 0.5° land grid: tenths of a °C for the monthly highs
// and lows, then mm of rain.
const observed = new Map<number, number[]>()
for (const name of fs.readdirSync(data('climate'))) {
  if (!/^\d+_\d+\.json$/.test(name)) continue
  const tile = JSON.parse(new TextDecoder().decode(fs.readFileSync(data(`climate/${name}`))))
  for (const [key, values] of Object.entries(tile as Record<string, number[]>)) {
    const [r, c] = key.split('_').map(Number)
    observed.set(r * 720 + c, values)
  }
}

interface Pair {
  band: number
  model: { months: number[]; rain: number }
  earth: { months: number[]; rain: number }
}
// Land cells with an observation at (or next to) their centre.
const pairs: Pair[] = []
for (let c = 0; c < grid.count; c++) {
  if (elevation[c] <= 0) continue
  const r = Math.round((89.97916666666667 - lat[c]) / 0.5)
  const col = Math.round((lon[c] + 179.97916666666666) / 0.5)
  let v: number[] | undefined
  for (const [dr, dc] of [
    [0, 0],
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ]) {
    v ??= observed.get((r + dr) * 720 + ((((col + dc) % 720) + 720) % 720))
  }
  if (!v) continue
  const months = (f: (m: number) => number) => Array.from({ length: 12 }, (_, m) => f(m))
  pairs.push({
    band: Math.min(8, Math.floor(Math.abs(lat[c]) / 10)),
    model: { months: months((m) => climate.monthly[m * grid.count + c]), rain: climate.rain[c] },
    earth: {
      months: months((m) => (v[m] + v[12 + m]) / 20),
      rain: months((m) => v[24 + m]).reduce((s, x) => s + x, 0),
    },
  })
}

const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length
const yearly = (months: number[]) => mean(months)
const seasons = (months: number[]) => Math.max(...months) - Math.min(...months)
/** Land means by 10° band (both hemispheres), for the model and for Earth. */
function bands(f: (side: Pair['model']) => number): { model: number; earth: number }[] {
  return Array.from({ length: 9 }, (_, b) => {
    const inBand = pairs.filter((p) => p.band === b)
    return {
      model: mean(inBand.map((p) => f(p.model))),
      earth: mean(inBand.map((p) => f(p.earth))),
    }
  })
}

describe('the climate model on Earth’s geography', () => {
  it('compares enough land to mean something', () => {
    expect(pairs.length).toBeGreaterThan(2000)
  })

  it('averages Earth’s ~14 °C', () => {
    expect(climate.meanTemperature).toBeGreaterThan(13)
    expect(climate.meanTemperature).toBeLessThan(16)
  })

  it('gets land temperatures by latitude within 5 °C', () => {
    for (const { model, earth } of bands((s) => yearly(s.months))) {
      expect(Math.abs(model - earth)).toBeLessThan(5)
    }
  })

  it('gives continents most of their seasons (land 40–70°: ~28–35 °C)', () => {
    for (const { model, earth } of bands((s) => seasons(s.months)).slice(4, 7)) {
      expect(model).toBeGreaterThan(0.75 * earth)
    }
  })

  it('rains most near the equator and least in the subtropics and polar regions', () => {
    const rain = bands((s) => s.rain).map((b) => b.model)
    expect(rain[0]).toBe(Math.max(...rain))
    expect(rain[2]).toBeLessThan(0.4 * rain[0])
    expect(rain[8]).toBeLessThan(rain[5])
  })

  it('keeps high latitudes as wet as Earth’s, within a factor of two', () => {
    for (const { model, earth } of bands((s) => s.rain).slice(6)) {
      expect(model / earth).toBeGreaterThan(0.5)
      expect(model / earth).toBeLessThan(2)
    }
  })

  it('puts wet and dry places where Earth has them (log-rain correlation)', () => {
    const x = pairs.map((p) => Math.log(p.model.rain + 10))
    const y = pairs.map((p) => Math.log(p.earth.rain + 10))
    const mx = mean(x)
    const my = mean(y)
    let sxy = 0
    let sxx = 0
    let syy = 0
    for (let i = 0; i < x.length; i++) {
      sxy += (x[i] - mx) * (y[i] - my)
      sxx += (x[i] - mx) ** 2
      syy += (y[i] - my) ** 2
    }
    expect(sxy / Math.sqrt(sxx * syy)).toBeGreaterThan(0.4)
  })

  it('gives most land the same Köppen group as Earth’s', () => {
    const same = pairs.filter(
      (p) =>
        koppen(p.model.months, p.model.rain).group === koppen(p.earth.months, p.earth.rain).group,
    ).length
    expect(same / pairs.length).toBeGreaterThan(0.55)
  })
})
