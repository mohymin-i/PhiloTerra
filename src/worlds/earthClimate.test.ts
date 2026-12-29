/**
 * The worlds' climate and rivers run on Earth's own geography (ETOPO
 * heights, public/data/earth) and checked, land cell by land cell, against
 * TerraClimate's 1991–2020 normals (public/data/climate), which the app
 * self-hosts for the real Earth.
 *
 * Known gaps, from these numbers: the model has no monsoons (India and
 * Southeast Asia come out at a quarter to two fifths of their rain) and no
 * subtropical highs over the continents, so land at 30–60° is 1.4–1.6 times
 * as wet as Earth's (Central Asia four times) and deserts too few; high
 * ground is a few degrees too cold. Rain up slopes is uneven: inland slopes
 * rising over 600 m get 1.2–1.5 times Earth's share of the rain upwind, yet
 * coasts in the westerlies (Norway, British Columbia, Patagonia) 47–58% of
 * theirs. Winters at 50–80° are ~6 °C too cold: the ocean currents
 * (currents.ts) carry no heat in this climate, so seas such as the Norwegian
 * Sea freeze over and the coasts beside them take the ice's cold. The rivers
 * of Siberia and Central Asia come out several times too big. At this grid's
 * ~110 km, the low sills of flat basins are averaged away, so the Amazon and
 * Congo basins hold lakes where Earth has floodplains and swamps.
 */
import { describe, expect, it } from 'vitest'
import { koppen } from './biomes'
import { computeClimate } from './climate'
import { icosphere } from './grid'
import type { Frame } from './history'
import { evaporatedShare, hydrology } from './hydrology'
import { DEFAULT_PARAMS } from './params'
import { data, earthHeights, fs } from './testData'

// The worlds' own grid (~110 km between cells), which the rivers need.
const grid = icosphere(6)
const deg = (rad: number) => (rad * 180) / Math.PI

const elevation = earthHeights(grid)
const lat = new Float64Array(grid.count)
const lon = new Float64Array(grid.count)
for (let c = 0; c < grid.count; c++) {
  lat[c] = deg(Math.asin(grid.xyz[3 * c + 2]))
  lon[c] = deg(Math.atan2(grid.xyz[3 * c + 1], grid.xyz[3 * c]))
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
  model: { months: number[]; rain: number; rains: number[] }
  earth: { months: number[]; rain: number; rains: number[] }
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
    model: {
      months: months((m) => climate.monthly[m * grid.count + c]),
      rain: climate.rain[c],
      rains: months((m) => climate.monthlyRain[m * grid.count + c]),
    },
    earth: {
      months: months((m) => (v[m] + v[12 + m]) / 20),
      rain: months((m) => v[24 + m]).reduce((s, x) => s + x, 0),
      rains: months((m) => v[24 + m]),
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

  it('gives land about as much rain as Earth’s gets', () => {
    // 784 mm a year against 720. Judged by the year's average temperature,
    // a continent's air held less than it does over its seasons and rained
    // too much (814 mm, and 402 on high ground against Earth's 349).
    const ratio = mean(pairs.map((p) => p.model.rain)) / mean(pairs.map((p) => p.earth.rain))
    expect(ratio).toBeGreaterThan(0.88)
    expect(ratio).toBeLessThan(1.12)
  })

  it('keeps high latitudes as wet as Earth’s, within a factor of two', () => {
    for (const { model, earth } of bands((s) => s.rain).slice(6)) {
      expect(model / earth).toBeGreaterThan(0.5)
      expect(model / earth).toBeLessThan(2)
    }
  })

  it('gets high ground’s and the wettest land’s rain about right', () => {
    // Without the limit on how far wind climbs (climate.ts), slopes wrung out
    // far too much: land over 1,500 m got 1,023 mm a year against Earth's 349,
    // and the wettest 1% of land at least 5,366 mm against 3,357.
    const high = pairs.filter((p) => elevation[p.cell] > 1500)
    const ratio = mean(high.map((p) => p.model.rain)) / mean(high.map((p) => p.earth.rain))
    expect(ratio).toBeGreaterThan(0.85)
    expect(ratio).toBeLessThan(1.15)
    const wettest = (side: 'model' | 'earth') =>
      pairs.map((p) => p[side].rain).sort((a, b) => b - a)[Math.floor(pairs.length / 100)]
    expect(Math.abs(wettest('model') / wettest('earth') - 1)).toBeLessThan(0.15)
  })

  it('rains on the Andes by the equator about as much as Earth does', () => {
    // Taking the cells as regular hexagons piled vapour up along the equator:
    // these slopes got up to 16,098 mm a year, 1.5 times Earth's on average.
    const andes = pairs.filter(
      ({ cell: c }) =>
        lat[c] >= -10 && lat[c] < 5 && lon[c] >= -80 && lon[c] < -70 && elevation[c] >= 500,
    )
    expect(andes.length).toBeGreaterThan(40)
    const ratio = mean(andes.map((p) => p.model.rain)) / mean(andes.map((p) => p.earth.rain))
    expect(ratio).toBeGreaterThan(0.67)
    expect(ratio).toBeLessThan(1.5)
    // Nor is any land wetter than Earth's wettest (7,726 mm).
    expect(Math.max(...pairs.map((p) => p.model.rain))).toBeLessThan(
      Math.max(...pairs.map((p) => p.earth.rain)),
    )
  })

  it('rains on coasts the wind climbs about as much as Earth does', () => {
    // Land 300–1,500 m above a sea the wind blows from.
    const coast = pairs.filter((p) => {
      const c = p.cell
      const z = grid.xyz[3 * c + 2]
      const lonHere = Math.atan2(grid.xyz[3 * c + 1], grid.xyz[3 * c])
      const [e, n] = [climate.windEast[c], climate.windNorth[c]]
      const wind = [
        -Math.sin(lonHere) * e - z * Math.cos(lonHere) * n,
        Math.cos(lonHere) * e - z * Math.sin(lonHere) * n,
        Math.sqrt(1 - z * z) * n,
      ]
      let upwind = -1
      let most = 0.5
      for (let k = grid.offsets[c]; k < grid.offsets[c + 1]; k++) {
        const from = [0, 1, 2].map((i) => grid.xyz[3 * c + i] - grid.xyz[3 * grid.neighbors[k] + i])
        const along = from.reduce((s, x, i) => s + x * wind[i], 0) / Math.hypot(...from)
        if (along > most) [most, upwind] = [along, grid.neighbors[k]]
      }
      return upwind >= 0 && elevation[upwind] <= 0 && elevation[c] >= 300 && elevation[c] < 1500
    })
    expect(coast.length).toBeGreaterThan(150)
    const ratio = mean(coast.map((p) => p.model.rain)) / mean(coast.map((p) => p.earth.rain))
    expect(ratio).toBeGreaterThan(0.75)
    expect(ratio).toBeLessThan(1.25)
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

  it('puts the treeline about where Earth’s is (warmest month 10 °C, 50–80°)', () => {
    // Earth: 1,216 of these cells beyond the treeline. Seasonal snow moved
    // the model's from 2,333 to about 2,000 (agreement 67% to 75%), sea ice
    // and sea air to ~1,600 (85%).
    const high = pairs.filter((p) => Math.abs(lat[p.cell]) >= 50 && Math.abs(lat[p.cell]) < 80)
    const tundra = (months: number[]) => Math.max(...months) < 10
    const same = high.filter((p) => tundra(p.model.months) === tundra(p.earth.months)).length
    expect(same / high.length).toBeGreaterThan(0.82)
  })

  it('warms summers inland from the coasts about as much as Earth does (50–80° N)', () => {
    // Steps from the sea, cell by cell.
    const steps = new Int32Array(grid.count).fill(-1)
    let ring: number[] = []
    for (let c = 0; c < grid.count; c++) {
      if (elevation[c] > 0) continue
      steps[c] = 0
      ring.push(c)
    }
    while (ring.length) {
      const next: number[] = []
      for (const c of ring) {
        for (let k = grid.offsets[c]; k < grid.offsets[c + 1]; k++) {
          const n = grid.neighbors[k]
          if (steps[n] >= 0) continue
          steps[n] = steps[c] + 1
          next.push(n)
        }
      }
      ring = next
    }
    const north = pairs.filter((p) => lat[p.cell] >= 50 && lat[p.cell] < 80)
    const warmest = (from: number, to: number, side: 'model' | 'earth') =>
      mean(
        north
          .filter((p) => steps[p.cell] >= from && steps[p.cell] <= to)
          .map((p) => Math.max(...p[side].months)),
      )
    // Earth: ~10 °C on the coasts, ~17 °C 8–15 cells (900–1,700 km) inland.
    const earth = warmest(8, 15, 'earth') - warmest(1, 1, 'earth')
    const model = warmest(8, 15, 'model') - warmest(1, 1, 'model')
    expect(model).toBeGreaterThan(earth / 1.5)
    expect(model).toBeLessThan(earth * 1.5)
  })

  it('keeps the polar sea at its melting point in summer, and far colder in winter, as sea ice does', () => {
    // Earth's central Arctic: about 0 °C in July, −30 °C or colder in
    // January. Open water couldn't fall below −1.8 °C.
    const months = (c: number) =>
      Array.from({ length: 12 }, (_, m) => climate.monthly[m * grid.count + c])
    const polar = Array.from({ length: grid.count }, (_, c) => c).filter(
      (c) => lat[c] >= 80 && elevation[c] <= 0,
    )
    expect(polar.length).toBeGreaterThan(100)
    const summer = mean(polar.map((c) => Math.max(...months(c))))
    const winter = mean(polar.map((c) => Math.min(...months(c))))
    expect(Math.abs(summer)).toBeLessThan(2)
    expect(winter).toBeLessThan(-25)
  })

  it('puts most land’s wettest month within two of Earth’s', () => {
    // 62%; by chance it would be 42% (5 months of 12).
    const wettest = (rains: number[]) => rains.indexOf(Math.max(...rains))
    const rainy = pairs.filter((p) => p.earth.rain > 100)
    const near = rainy.filter((p) => {
      const apart = Math.abs(wettest(p.model.rains) - wettest(p.earth.rains))
      return Math.min(apart, 12 - apart) <= 2
    }).length
    expect(near / rainy.length).toBeGreaterThan(0.55)
  })

  it('gives most land the same Köppen group as Earth’s', () => {
    const same = pairs.filter(
      (p) =>
        koppen(p.model.months, p.model.rains).group === koppen(p.earth.months, p.earth.rains).group,
    ).length
    expect(same / pairs.length).toBeGreaterThan(0.55)
  })
})

describe('Earth without life', () => {
  const bare = computeClimate({ elevation } as Frame, grid, {
    seed: 'Earth',
    ...DEFAULT_PARAMS,
    life: false,
  })
  /** The land's rain and how much of it evaporates again, mm a year. */
  const land = (cl: typeof climate, life: boolean) => {
    let rain = 0
    let evaporation = 0
    let cells = 0
    for (let c = 0; c < grid.count; c++) {
      if (elevation[c] <= 0) continue
      cells++
      rain += cl.rain[c]
      evaporation += cl.rain[c] * evaporatedShare(cl.evaporation[c], cl.rain[c], life)
    }
    return { rain: rain / cells, evaporation: evaporation / cells }
  }

  it('gives far less water back to the air, and gets less rain', () => {
    // Kleidon, Fraedrich & Heimann (2000): over three times the evaporation
    // on a green planet's land as on a desert one's (3.7 here), and twice the
    // rain (only 1.1 times here: see climate.ts).
    const alive = land(climate, true)
    const dead = land(bare, false)
    expect(alive.evaporation / dead.evaporation).toBeGreaterThan(3)
    expect(alive.evaporation / dead.evaporation).toBeLessThan(4.5)
    expect(alive.rain / dead.rain).toBeGreaterThan(1.05)
    expect(alive.rain / dead.rain).toBeLessThan(2.2)
  })

  it('is as warm as with it', () => {
    expect(bare.monthly).toEqual(climate.monthly)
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
