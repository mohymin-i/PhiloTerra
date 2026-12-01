import { describe, expect, it } from 'vitest'
import { dailyInsolation } from './climate'
import { EARTH_RUNOFF_MM, SHELF_DEPTH, erode, runoffAt } from './erosion'
import { icosphere } from './grid'
import { drainage, evaporatedShare } from './hydrology'
import { CRUST, ISOSTATIC_FACTOR } from './tectonics'

interface NodeFs {
  readFileSync(path: URL): Uint8Array
  readdirSync(path: URL): string[]
}
// Tests run under Node; the app's types leave Node's out.
const fs = (
  globalThis as unknown as { process: { getBuiltinModule(id: 'node:fs'): NodeFs } }
).process.getBuiltinModule('node:fs')
const data = (path: string) => new URL(`../../public/data/${path}`, import.meta.url)

describe("Earth's runoff by latitude", () => {
  it('comes from TerraClimate’s normals, and adds up to what Earth’s rivers carry', () => {
    // Each 0.5° land cell: its rain, potential evaporation by Hargreaves &
    // Samani (1985) from the monthly highs and lows and the sunlight at the
    // top of the air mid-month, and the Budyko–Fu split between them.
    const bands = 36
    const area = new Float64Array(bands)
    const runoff = new Float64Array(bands)
    let total = 0
    const tilt = (23.44 * Math.PI) / 180
    for (const name of fs.readdirSync(data('climate'))) {
      if (!/^\d+_\d+\.json$/.test(name)) continue
      const tile = JSON.parse(new TextDecoder().decode(fs.readFileSync(data(`climate/${name}`))))
      for (const [key, v] of Object.entries(tile as Record<string, number[]>)) {
        const lat = 89.97916666666667 - 0.5 * Number(key.split('_')[0])
        const phi = (lat * Math.PI) / 180
        let rain = 0
        let potential = 0
        for (let m = 0; m < 12; m++) {
          const [high, low] = [v[m] / 10, v[12 + m] / 10]
          // Months from the March equinox, ~2.7 months into the year.
          const dec = Math.asin(Math.sin(tilt) * Math.sin((2 * Math.PI * (m + 0.5 - 2.7)) / 12))
          // W/m² to MJ/m² a day, then to mm of water evaporated a day.
          const sun = dailyInsolation(1361, phi, dec) * 0.0864 * 0.408
          const perDay =
            0.0023 * sun * ((high + low) / 2 + 17.8) * Math.sqrt(Math.max(0, high - low))
          potential += Math.max(0, perDay) * 30.44
          rain += v[24 + m]
        }
        const cellKm2 = Math.cos(phi) * (0.5 * 111.195) ** 2
        const q = rain * (1 - evaporatedShare(potential, rain))
        const b = Math.min(bands - 1, Math.floor((lat + 90) / 5))
        area[b] += cellKm2
        runoff[b] += q * cellKm2
        total += (q * cellKm2) / 1e6
      }
    }
    // Both hemispheres together, from the equator out.
    for (let k = 0; k < EARTH_RUNOFF_MM.length; k++) {
      const [n, s] = [bands / 2 + k, bands / 2 - 1 - k]
      expect((runoff[n] + runoff[s]) / (area[n] + area[s])).toBeCloseTo(EARTH_RUNOFF_MM[k], -0.5)
    }
    // Dai & Trenberth (2002): 37,288 ± 662 km³ a year reaches the sea.
    expect(total).toBeGreaterThan(0.9 * 37288)
    expect(total).toBeLessThan(1.1 * 37288)
  })

  it('is read between band centres, the same north and south', () => {
    expect(runoffAt(0)).toBe(EARTH_RUNOFF_MM[0])
    expect(runoffAt(1)).toBe(EARTH_RUNOFF_MM.at(-1))
    const at = (deg: number) => runoffAt(Math.sin((deg * Math.PI) / 180))
    expect(at(10)).toBeCloseTo((EARTH_RUNOFF_MM[1] + EARTH_RUNOFF_MM[2]) / 2, 6)
    expect(at(-33)).toBeCloseTo(at(33), 9)
  })
})

describe('rivers wearing the land down', () => {
  const grid = icosphere(5)
  const radiusKm = 6371
  const deg = (rad: number) => (rad * 180) / Math.PI
  /** Degrees from a point. */
  const from = (c: number, lat: number, lon: number) => {
    const [p, l] = [(lat * Math.PI) / 180, (lon * Math.PI) / 180]
    const dot =
      grid.xyz[3 * c] * Math.cos(p) * Math.cos(l) +
      grid.xyz[3 * c + 1] * Math.cos(p) * Math.sin(l) +
      grid.xyz[3 * c + 2] * Math.sin(p)
    return deg(Math.acos(Math.max(-1, Math.min(1, dot))))
  }
  const nearest = (lat: number, lon: number) => {
    let best = 0
    for (let c = 1; c < grid.count; c++) if (from(c, lat, lon) < from(best, lat, lon)) best = c
    return best
  }
  /** A landscape: continental crust where `height` gives a number, deep ocean floor elsewhere. */
  const landscape = (height: (c: number) => number | null) => {
    const elevation = new Float32Array(grid.count)
    const crust = new Uint8Array(grid.count)
    for (let c = 0; c < grid.count; c++) {
      const h = height(c)
      crust[c] = h === null ? CRUST.oceanic : CRUST.continental
      elevation[c] = h ?? -4000
    }
    return { elevation, crust }
  }
  const cone = (c: number, lat: number, lon: number, radius: number) =>
    Math.max(0, 2500 * (1 - from(c, lat, lon) / radius))

  // A continent on the equator with a steep peak to the west and a broad,
  // flat-topped plateau as high to the east, and the same peak at 25° N.
  const world = landscape((c) => {
    const onLand = from(c, 0, 0) < 40 || from(c, 25, -15) < 8
    if (!onLand) return null
    const plateau = Math.min(2500, Math.max(0, (2500 * (12 - from(c, 0, 18))) / 4))
    return 200 + Math.max(cone(c, 0, -15, 4), cone(c, 25, -15, 4), plateau)
  })
  const step = erode(grid, world.elevation, world.crust, radiusKm, 5)
  const eroded = (lat: number, lon: number) => step.eroded[nearest(lat, lon)]

  it('wears steep slopes far faster than a plateau’s flat top', () => {
    expect(eroded(0, -15)).toBeGreaterThan(10 * eroded(0, 18))
  })

  it('wears wet ground faster than dry', () => {
    // The same peak where ~870 mm a year runs off, and at 25° (~140 mm).
    expect(eroded(0, -15)).toBeGreaterThan(3 * eroded(25, -15))
  })

  it('never cuts below sea level, nor touches ocean floor', () => {
    for (let c = 0; c < grid.count; c++) {
      if (world.crust[c] === CRUST.oceanic) {
        expect(step.eroded[c]).toBe(0)
        expect(step.deposited[c]).toBe(0)
      } else if (world.elevation[c] > 0) {
        expect(world.elevation[c] - ISOSTATIC_FACTOR * step.eroded[c]).toBeGreaterThanOrEqual(0)
      }
    }
  })

  it('keeps every grain: what is worn away is laid down or reaches the deep sea', () => {
    const cellArea = (4 * Math.PI * (radiusKm * 1000) ** 2) / grid.count
    const laid = step.deposited.reduce((s, d) => s + d * cellArea, 0) / 5e6
    expect(step.erodedRate).toBeGreaterThan(0)
    expect(Math.abs(laid + step.lostRate - step.erodedRate) / step.erodedRate).toBeLessThan(1e-5)
  })

  it('fills a basin with sediment up to its outlet, and builds shelves to the shelf break', () => {
    // A range by a basin on the continent, which a shelf 500 m deep rings
    // (deposits are kept as 32-bit floats, good to a fraction of a mm).
    const basin = (c: number) => from(c, 0, 10) < 6
    const shelf = landscape((c) => {
      const r = from(c, 0, 0)
      if (r >= 46) return null
      if (r >= 40) return -500
      return 200 + cone(c, 0, -2, 10) - (basin(c) ? 600 * (1 - from(c, 0, 10) / 6) : 0)
    })
    const after = erode(grid, shelf.elevation, shelf.crust, radiusKm, 5)
    const { filled } = drainage(grid, shelf.elevation)
    let inBasin = 0
    let onShelf = 0
    for (let c = 0; c < grid.count; c++) {
      const raised = shelf.elevation[c] + ISOSTATIC_FACTOR * after.deposited[c]
      if (basin(c) && after.deposited[c] > 0) {
        inBasin++
        expect(raised).toBeLessThanOrEqual(filled[c] + 1e-3)
      }
      if (shelf.elevation[c] === -500 && after.deposited[c] > 0) {
        onShelf++
        expect(raised).toBeLessThanOrEqual(-SHELF_DEPTH + 1e-3)
      }
    }
    expect(inBasin).toBeGreaterThan(0)
    expect(onShelf).toBeGreaterThan(0)
  })
})
