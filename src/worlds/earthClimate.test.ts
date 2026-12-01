/**
 * The worlds' climate and rivers run on Earth's own geography (ETOPO
 * heights, public/data/earth) and checked, land cell by land cell, against
 * TerraClimate's 1991–2020 normals (public/data/climate), which the app
 * self-hosts for the real Earth.
 *
 * Known gaps, from these numbers: the model has no monsoons (India and
 * Southeast Asia come out at about a third of their rain) and no
 * subtropical highs over the continents, so interiors and plateaus at
 * 30–50° are about twice as wet as Earth's and deserts too few; high
 * ground is a few degrees too cold. So the rivers of Siberia and Central
 * Asia come out several times too big. At this grid's ~110 km, the low
 * sills of flat basins are averaged away, so the Amazon and Congo basins
 * hold lakes where Earth has floodplains and swamps.
 */
import { describe, expect, it } from 'vitest'
import { koppen } from './biomes'
import { computeClimate } from './climate'
import { icosphere } from './grid'
import type { Frame } from './history'
import { evaporatedShare, hydrology } from './hydrology'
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

// The worlds' own grid (~110 km between cells), which the rivers need.
const grid = icosphere(6)
const deg = (rad: number) => (rad * 180) / Math.PI

// Earth's heights on the grid: ETOPO every 0.25° (Int16, row 0 at 90° N,
// column 0 at 180° W), averaged over about a cell's width.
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
  for (let dr = -2; dr <= 2; dr++) {
    for (let dc = -2; dc <= 2; dc++) {
      const r = Math.min(720, Math.max(0, row + dr))
      sum += etopo[r * 1441 + ((((col + dc) % 1440) + 1440) % 1440)]
    }
  }
  elevation[c] = Math.round(sum / 25)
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
  cell: number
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
    cell: c,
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

describe('the rivers on Earth’s geography', () => {
  const rivers = hydrology(grid, elevation, climate.rain, climate.evaporation, 6371)
  const cellArea = (4 * Math.PI * 6371 ** 2) / grid.count // km²
  const near = (c: number, la: number, lo: number, within: number) =>
    Math.abs(lat[c] - la) < within && Math.abs(lon[c] - lo) < within

  it('with Earth’s own rain, sends Earth’s share of it to the sea', () => {
    // Land gets ~113,000 km³ of rain a year and ~40,000 km³ runs off
    // (Trenberth et al. 2007, J. Hydrometeorol. 8).
    let rain = 0
    let runoff = 0
    for (const p of pairs) {
      rain += p.earth.rain
      runoff += p.earth.rain * (1 - evaporatedShare(climate.evaporation[p.cell], p.earth.rain))
    }
    expect(runoff / rain).toBeGreaterThan(0.3)
    expect(runoff / rain).toBeLessThan(0.42)
    const km3 = (runoff * cellArea) / 1e6
    expect(km3).toBeGreaterThan(32000)
    expect(km3).toBeLessThan(48000)
  })

  it('makes the Amazon the biggest river, at its mouth, from a basin like its own', () => {
    let mouth = -1
    for (let c = 0; c < grid.count; c++) {
      const d = rivers.downstream[c]
      if (elevation[c] > 0 && d >= 0 && elevation[d] <= 0) {
        if (mouth < 0 || rivers.discharge[c] > rivers.discharge[mouth]) mouth = c
      }
    }
    expect(near(mouth, 0, -50, 4)).toBe(true)
    // The Amazon drains about 7 million km² (Encyclopaedia Britannica, “Amazon River”).
    let basin = 0
    for (let c = 0; c < grid.count; c++) {
      let x = c
      while (elevation[x] > 0 && x !== mouth && rivers.downstream[x] >= 0) x = rivers.downstream[x]
      if (x === mouth) basin += cellArea
    }
    expect(basin).toBeGreaterThan(5e6)
    expect(basin).toBeLessThan(8.5e6)
  })

  it('fills the Great Lakes', () => {
    let cells = 0
    for (let c = 0; c < grid.count; c++) {
      if (rivers.lake[c] && lat[c] > 41 && lat[c] < 49 && lon[c] > -92 && lon[c] < -76) cells++
    }
    expect(cells).toBeGreaterThanOrEqual(2)
  })
})
