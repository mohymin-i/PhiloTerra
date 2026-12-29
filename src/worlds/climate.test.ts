import { describe, expect, it } from 'vitest'
import { koppen } from './biomes'
import { computeClimate, dailyInsolation, saturationVapour } from './climate'
import { icosphere } from './grid'
import { frameOf, startHistory } from './history'
import { DEFAULT_PARAMS, type WorldParams } from './params'
import { buildWorld } from './tectonics'

const grid = icosphere(5)
const earth: WorldParams = { seed: 'Cthonia', ...DEFAULT_PARAMS }
const frame = frameOf(startHistory(buildWorld(earth, grid)), 0)
const climate = computeClimate(frame, grid, earth)

const deg = (rad: number) => (rad * 180) / Math.PI
function band(lo: number, hi: number, field: (c: number) => number): number {
  let sum = 0
  let n = 0
  for (let c = 0; c < grid.count; c++) {
    const lat = Math.abs(deg(Math.asin(grid.xyz[3 * c + 2])))
    if (lat >= lo && lat < hi) {
      sum += field(c)
      n++
    }
  }
  return sum / n
}
const annual = (c: number) => {
  let s = 0
  for (let m = 0; m < 12; m++) s += climate.monthly[m * grid.count + c]
  return s / 12
}
const range = (cl: typeof climate, c: number) => {
  let hi = -Infinity
  let lo = Infinity
  for (let m = 0; m < 12; m++) {
    hi = Math.max(hi, cl.monthly[m * grid.count + c])
    lo = Math.min(lo, cl.monthly[m * grid.count + c])
  }
  return hi - lo
}

describe('sunlight and vapour', () => {
  it('gives the textbook daily-mean insolation', () => {
    const tilt = (23.44 * Math.PI) / 180
    // Equator at equinox: S/π.
    expect(dailyInsolation(1361, 0, 0)).toBeCloseTo(1361 / Math.PI, 6)
    // Pole at its summer solstice: S sin(δ); in polar night, nothing.
    expect(dailyInsolation(1361, Math.PI / 2, tilt)).toBeCloseTo(1361 * Math.sin(tilt), 3)
    expect(dailyInsolation(1361, (80 * Math.PI) / 180, -tilt)).toBe(0)
  })

  it('holds ~7% more vapour per kelvin (Bolton 1980)', () => {
    expect(saturationVapour(0)).toBeCloseTo(6.112, 3)
    expect(saturationVapour(30)).toBeCloseTo(42.45, 1)
    expect(saturationVapour(21) / saturationVapour(20)).toBeCloseTo(1.065, 2)
  })
})

describe('rain through the year', () => {
  it('adds up to the year’s', () => {
    for (let c = 0; c < grid.count; c += 7) {
      let sum = 0
      for (let m = 0; m < 12; m++) sum += climate.monthlyRain[m * grid.count + c]
      expect(sum).toBeCloseTo(climate.rain[c], -1)
      expect(Math.abs(sum - climate.rain[c])).toBeLessThanOrEqual(0.001 * climate.rain[c] + 0.01)
    }
  })

  it('has seasons on a tilted planet and barely any on an upright one', () => {
    const swing = (cl: typeof climate) => {
      let total = 0
      for (let c = 0; c < grid.count; c++) {
        let most = 0
        for (let m = 0; m < 12; m++) most = Math.max(most, cl.monthlyRain[m * grid.count + c])
        total += cl.rain[c] > 0 ? (12 * most) / cl.rain[c] - 1 : 0
      }
      return total / grid.count
    }
    const upright = computeClimate(frame, grid, { ...earth, tiltDeg: 0 })
    expect(swing(climate)).toBeGreaterThan(0.3)
    expect(swing(upright)).toBeLessThan(0.1)
  })
})

describe('an Earth-like climate', () => {
  it('averages about Earth’s 14–15 °C, warm tropics, cold poles', () => {
    expect(climate.regime).toBe('temperate')
    expect(climate.meanTemperature).toBeGreaterThan(12)
    expect(climate.meanTemperature).toBeLessThan(18)
    expect(band(0, 15, annual)).toBeGreaterThan(band(60, 75, annual) + 25)
  })

  it('rains about Earth’s ~1,000 mm a year, most at the equator', () => {
    expect(climate.meanRain).toBeGreaterThan(600)
    expect(climate.meanRain).toBeLessThan(1300)
    const rain = (c: number) => climate.rain[c]
    expect(band(0, 10, rain)).toBeGreaterThan(1.5 * band(20, 35, rain))
  })

  it('has ice near the poles but not over most of the planet (Earth ~10%)', () => {
    const share = climate.ice.reduce((s, v) => s + v, 0) / grid.count
    expect(share).toBeGreaterThan(0.03)
    expect(share).toBeLessThan(0.3)
  })

  it('gives land wider seasons than the sea at high latitudes', () => {
    let land = 0
    let sea = 0
    let nLand = 0
    let nSea = 0
    for (let c = 0; c < grid.count; c++) {
      if (Math.abs(deg(Math.asin(grid.xyz[3 * c + 2]))) < 45) continue
      if (frame.elevation[c] > 0) {
        land += range(climate, c)
        nLand++
      } else {
        sea += range(climate, c)
        nSea++
      }
    }
    expect(land / nLand).toBeGreaterThan(sea / nSea)
  })
})

describe('rain shadows', () => {
  // A continent across the westerlies (35–55°) with a 2.5 km ridge running
  // north–south at 15–20° E.
  const elevation = new Int16Array(grid.count)
  const lon = (c: number) => deg(Math.atan2(grid.xyz[3 * c + 1], grid.xyz[3 * c]))
  const lat = (c: number) => deg(Math.asin(grid.xyz[3 * c + 2]))
  for (let c = 0; c < grid.count; c++) {
    const onLand = lat(c) > 35 && lat(c) < 55 && lon(c) > 0 && lon(c) < 60
    elevation[c] = !onLand ? -4000 : lon(c) > 15 && lon(c) < 20 ? 2500 : 200
  }
  const ridge = computeClimate({ ...frame, elevation }, grid, earth)
  // The same land with no air lifted or lowered, as if it were flat.
  const plain = computeClimate(
    { ...frame, elevation: elevation.map((e) => Math.min(e, 200)) },
    grid,
    earth,
  )
  const strip = (from: number, to: number, climate = ridge) => {
    let sum = 0
    let n = 0
    for (let c = 0; c < grid.count; c++) {
      if (lat(c) > 40 && lat(c) < 50 && lon(c) >= from && lon(c) < to) {
        sum += climate.rain[c]
        n++
      }
    }
    return sum / n
  }
  const upwind = strip(5, 12)

  it('wrings rain out of the air the wind lifts up a range', () => {
    // Rain thins with height to e^(−2.5/2) of the plain's; lifting adds to
    // that on the side facing the wind, and not on the other.
    const thinned = Math.exp(-2500 / 2000)
    expect(strip(15, 17.5) / strip(15, 17.5, plain)).toBeGreaterThan(2 * thinned)
    expect(strip(15, 17.5)).toBeGreaterThan(1.5 * strip(17.5, 20))
  })

  it('leaves the air coming down the lee side drier', () => {
    expect(strip(20, 25)).toBeLessThan(0.85 * upwind)
  })
})

describe('other planets', () => {
  it('has no seasons without tilt', () => {
    const flat = computeClimate(frame, grid, { ...earth, tiltDeg: 0 })
    for (let c = 0; c < grid.count; c += 37) expect(range(flat, c)).toBeLessThan(1)
  })

  it('freezes over far from its star, and boils dry close in', () => {
    expect(computeClimate(frame, grid, { ...earth, distanceAu: 1.4, air: 'thin' }).regime).toBe(
      'snowball',
    )
    const hot = computeClimate(frame, grid, { ...earth, distanceAu: 0.8 })
    expect(hot.regime).toBe('runaway')
    expect(hot.meanRain).toBe(0)
  })
})

describe('Köppen zones', () => {
  const flat = (t: number) => Array(12).fill(t)
  const seasons = (cold: number, warm: number) =>
    Array.from(
      { length: 12 },
      (_, m) => cold + ((warm - cold) * (1 - Math.cos((m * Math.PI) / 6))) / 2,
    )
  /** A year's rain, mm, spread evenly or falling mostly around the turn of the year. */
  const even = (year: number) => new Array(12).fill(year / 12)
  const midwinter = (year: number) =>
    Array.from({ length: 12 }, (_, m) => (year / 12) * (1 + 0.97 * Math.cos((m * Math.PI) / 6)))
  const midsummer = (year: number) =>
    Array.from({ length: 12 }, (_, m) => (year / 12) * (1 - 0.97 * Math.cos((m * Math.PI) / 6)))

  it('classify the textbook cases (Peel et al. 2007)', () => {
    expect(koppen(flat(27), even(2500)).code).toBe('Af')
    expect(koppen(flat(25), even(100)).code).toBe('BWh')
    expect(koppen(seasons(-5, 25), even(300)).code).toBe('BSk')
    expect(koppen(seasons(5, 20), even(800)).code).toBe('Cf')
    expect(koppen(seasons(-15, 22), even(600)).code).toBe('Df')
    expect(koppen(seasons(-30, 5), even(300)).code).toBe('ET')
    expect(koppen(flat(-20), even(100)).code).toBe('EF')
  })

  it('tell climates apart by the season their rain falls in', () => {
    // In the tropics, a dry season makes a savanna, or a monsoon forest where the year is wet enough.
    expect(koppen(flat(27), midsummer(1200)).code).toBe('Aw')
    expect(koppen(flat(27), midsummer(3000)).code).toBe('Am')
    // Dry summers (the Mediterranean) and dry winters (monsoon Asia).
    expect(koppen(seasons(8, 25), midwinter(700)).code).toBe('Cs')
    expect(koppen(seasons(8, 25), midsummer(1000)).code).toBe('Cw')
    expect(koppen(seasons(-10, 22), midwinter(700)).code).toBe('Ds')
    expect(koppen(seasons(-10, 22), midsummer(700)).code).toBe('Dw')
    // Six months on, in the south, the same rain falls in the other season.
    const south = seasons(25, 8)
    expect(koppen(south, midwinter(1000)).code).toBe('Cw')
    expect(koppen(south, midsummer(700)).code).toBe('Cs')
    // Summer rain dries up sooner: the same amount makes a steppe of a hot-summer place.
    expect(koppen(seasons(3, 21), midwinter(400)).group).toBe('C')
    expect(koppen(seasons(3, 21), midsummer(400)).group).toBe('B')
  })

  it('name no plants on a world without life', () => {
    const plants = /forest|savanna|steppe|tundra|taiga/i
    const cases: [number[], number[]][] = [
      [flat(27), even(2500)],
      [flat(27), midsummer(3000)],
      [flat(27), midsummer(1200)],
      [flat(24), even(400)],
      [seasons(-5, 25), even(300)],
      [seasons(-15, 18), even(600)],
      [seasons(-30, 5), even(300)],
    ]
    for (const [t, r] of cases) {
      const alive = koppen(t, r)
      const bare = koppen(t, r, false)
      expect(alive.name).toMatch(plants)
      expect(bare.name).not.toMatch(plants)
      expect(bare.code).toBe(alive.code)
    }
  })
})
