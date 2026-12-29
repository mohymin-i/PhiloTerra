import { describe, expect, it } from 'vitest'
import { icosphere, latLonToVector, nearestCell, type Grid } from './grid'
import { MAX_PLATES, type Frame } from './history'
import { plateName } from './names'
import { Gazetteer, plateRegions, type FrameRegions, type RegionFamily } from './regions'
import { CRUST } from './tectonics'
import { earthHeights } from './testData'

const deg = (rad: number) => (rad * 180) / Math.PI
/** One degree of turn, radians: in 10 Myr, a plate turning 0.1° a Myr carries its crust ~1,100 km. */
const DEGREE = Math.PI / 180

/** A one-plate world turning about the poles by `omega` (radians a Myr): land where `land` says, and mountain roots where `high` says. */
function toyFrame(
  grid: Grid,
  land: (lat: number, lon: number) => boolean,
  {
    omega = 0,
    high = () => false,
  }: { omega?: number; high?: (lat: number, lon: number) => boolean } = {},
): Frame {
  const n = grid.count
  const frame: Frame = {
    ma: 0,
    plates: [{ pole: [0, 0, 1], omega, continentalShare: 0.3 }],
    plate: new Uint8Array(n),
    crust: new Uint8Array(n),
    boundary: new Uint8Array(n),
    thicknessKm: new Uint8Array(n).fill(7),
    ageMyr: new Uint16Array(n).fill(100),
    elevation: new Int16Array(n).fill(-4000),
    volcanic: new Uint8Array(n),
    rock: new Uint8Array(n),
    hotspots: [],
  }
  for (let c = 0; c < n; c++) {
    const lat = deg(Math.asin(grid.xyz[3 * c + 2]))
    const lon = deg(Math.atan2(grid.xyz[3 * c + 1], grid.xyz[3 * c]))
    if (!land(lat, lon)) continue
    const mountains = high(lat, lon)
    frame.crust[c] = CRUST.continental
    frame.thicknessKm[c] = mountains ? 50 : 39
    frame.elevation[c] = mountains ? 2000 : 300
  }
  return frame
}

/** Degrees between two points. */
function apart(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const [a, b] = [latLonToVector(lat1, lon1), latLonToVector(lat2, lon2)]
  return deg(Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])))
}

const regionAt = (
  grid: Grid,
  regions: FrameRegions,
  family: RegionFamily,
  lat: number,
  lon: number,
) => {
  const m = regions.member[family][nearestCell(grid, ...latLonToVector(lat, lon))]
  return m ? regions[family][m - 1] : undefined
}

describe("Earth's map, read the same way", () => {
  // The worlds' own grid, so its straits are as wide as on a world's map.
  const grid = icosphere(6)
  const elevation = earthHeights(grid)
  const frame = toyFrame(grid, () => false)
  frame.elevation.set(elevation)
  const regions = new Gazetteer('Earth', grid, 10, MAX_PLATES).add(frame)
  const at = (family: RegionFamily, lat: number, lon: number) =>
    regionAt(grid, regions, family, lat, lon)

  it('splits the sea into the Pacific, Atlantic, Indian and Arctic Oceans, and seas', () => {
    // North of Hawaii, off Japan and in the South Pacific.
    const pacific = at('water', 25, -160)!
    expect(pacific.kind).toBe('ocean')
    expect(pacific.share).toBeGreaterThan(0.25)
    expect(at('water', 30, 150)).toBe(pacific)
    expect(at('water', -30, -120)).toBe(pacific)
    // The Atlantic splits where it narrows, between Brazil and West Africa.
    const oceans = [pacific, at('water', 35, -40), at('water', -25, -15), at('water', -20, 80)]
    oceans.push(at('water', 85, 0))
    for (const ocean of oceans) expect(ocean?.kind).toBe('ocean')
    expect(new Set(oceans).size).toBe(5)
    expect(regions.water.filter((r) => r.kind === 'ocean')).toHaveLength(5)
    // The Mediterranean and Hudson Bay, behind their straits.
    for (const [lat, lon] of [
      [35, 18],
      [60, -85],
    ]) {
      const sea = at('water', lat, lon)
      expect(sea?.kind).toBe('sea')
      expect(oceans).not.toContain(sea)
    }
  })

  it('finds its continents and its big islands', () => {
    // Paris, Beijing and Nairobi: Africa and Eurasia are one landmass.
    const afroEurasia = at('land', 48.85, 2.35)!
    expect(afroEurasia.kind).toBe('continent')
    expect(at('land', 39.9, 116.4)).toBe(afroEurasia)
    expect(at('land', -1.29, 36.8)).toBe(afroEurasia)
    // Denver, Brasília (the Isthmus of Panama is narrower than a cell),
    // Alice Springs and the South Pole.
    for (const [lat, lon] of [
      [39.7, -105],
      [-15.8, -47.9],
      [-23.7, 133.9],
      [-89, 0],
    ]) {
      expect(at('land', lat, lon)?.kind).toBe('continent')
    }
    expect(regions.land.filter((r) => r.kind === 'continent')).toHaveLength(5)
    // Madagascar, Borneo and New Guinea.
    for (const [lat, lon] of [
      [-19, 46.9],
      [1, 114],
      [-5.5, 142],
    ]) {
      expect(at('land', lat, lon)?.kind).toBe('island')
    }
  })
})

describe('following places through a history', () => {
  const grid = icosphere(5)

  it('keeps a drifting island’s name, following it with its plate', () => {
    // An island 5° across, carried 10° east every frame.
    const island = (t: number) => (lat: number, lon: number) => apart(lat, lon, 0, 10 * t) < 5
    const drifting = new Gazetteer('Cthonia', grid, 10, MAX_PLATES)
    const names = [0, 1, 2, 3, 4].map(
      (t) => drifting.add(toyFrame(grid, island(t), { omega: DEGREE })).land[0].name,
    )
    expect(new Set(names).size).toBe(1)
    expect(drifting.frames[0].land[0].kind).toBe('island')
    // Not knowing it moved, each frame's island would be a new one.
    const lost = new Gazetteer('Cthonia', grid, 10, MAX_PLATES)
    const guesses = [0, 1, 2].map((t) => lost.add(toyFrame(grid, island(t))).land[0].name)
    expect(new Set(guesses).size).toBe(3)
  })

  it('gives land that joins up the name of the bigger part', () => {
    const continent = (lat: number, lon: number) => apart(lat, lon, 0, 0) < 15
    const island = (lat: number, lon: number) => apart(lat, lon, 0, 25) < 5
    const g = new Gazetteer('Cthonia', grid, 10, MAX_PLATES)
    const before = g.add(toyFrame(grid, (la, lo) => continent(la, lo) || island(la, lo)))
    expect(before.land.map((r) => r.kind)).toEqual(['continent', 'island'])
    const bridge = (lat: number, lon: number) => Math.abs(lat) < 3 && lon > 0 && lon < 25
    const after = g.add(
      toyFrame(grid, (la, lo) => continent(la, lo) || island(la, lo) || bridge(la, lo)),
    )
    expect(after.land).toHaveLength(1)
    expect(after.land[0].name).toBe(before.land[0].name)
  })

  it('keeps the name on the bigger part when land splits, and names the other anew', () => {
    const continent = (lat: number, lon: number) => apart(lat, lon, 0, 0) < 20
    const g = new Gazetteer('Cthonia', grid, 10, MAX_PLATES)
    const before = g.add(toyFrame(grid, continent))
    const after = g.add(toyFrame(grid, (la, lo) => continent(la, lo) && (lo < 6 || lo > 11)))
    expect(after.land).toHaveLength(2)
    expect(after.land[0].name).toBe(before.land[0].name)
    expect(after.land[1].name).not.toBe(before.land[0].name)
  })

  it('gives every place its own name, from the world’s name', () => {
    const land = (t: number) => (lat: number, lon: number) =>
      apart(lat, lon, 0, 0) < 20 + 3 * t ||
      apart(lat, lon, 40, 120) < 8 ||
      apart(lat, lon, -50, -60 + 5 * t) < 4
    const run = () => {
      const g = new Gazetteer('Cthonia', grid, 10, MAX_PLATES)
      return [0, 1, 2].map((t) => g.add(toyFrame(grid, land(t))))
    }
    const frames = run()
    const taken = new Set(['Cthonia'])
    for (let p = 0; p < MAX_PLATES; p++) taken.add(plateName('Cthonia', p))
    for (const f of frames) {
      const bases = [...f.land, ...f.water, ...f.range].map((r) => r.name.split(' ')[0])
      expect(new Set(bases).size).toBe(bases.length)
      for (const b of bases) expect(taken.has(b), b).toBe(false)
    }
    expect(run().map((f) => f.land.map((r) => r.name))).toEqual(
      frames.map((f) => f.land.map((r) => r.name)),
    )
  })
})

describe('finding places in a frame', () => {
  const grid = icosphere(5)

  it('names a range of thickened crust, and labels it on its crest', () => {
    const crest = (lat: number, lon: number) => Math.abs(lat) < 3 && Math.abs(lon) < 15
    const frame = toyFrame(grid, (la, lo) => apart(la, lo, 0, 0) < 25, { high: crest })
    const { range } = new Gazetteer('Cthonia', grid, 10, MAX_PLATES).add(frame)
    expect(range).toHaveLength(1)
    expect(range[0].name).toMatch(/ Mountains$/)
    const [x, y, z] = [3 * range[0].cell, 3 * range[0].cell + 1, 3 * range[0].cell + 2]
    expect(crest(deg(Math.asin(grid.xyz[z])), deg(Math.atan2(grid.xyz[y], grid.xyz[x])))).toBe(true)
  })

  it('splits the sea where it narrows between coasts, not across open water', () => {
    // Two walls of land from pole to pole, at 0° and 180°, leaving the sea
    // open around the poles: narrowly, or widely.
    const walls = (reach: number) => (lat: number, lon: number) =>
      Math.abs(lat) < reach && (Math.abs(lon) < 5 || Math.abs(lon) > 175)
    const sea = (reach: number) =>
      new Gazetteer('Cthonia', grid, 10, MAX_PLATES).add(toyFrame(grid, walls(reach))).water
    const narrow = sea(72)
    expect(narrow.map((r) => r.kind)).toEqual(['ocean', 'ocean'])
    expect(narrow[0].share).toBeCloseTo(narrow[1].share, 1)
    expect(sea(20)).toHaveLength(1)
  })

  it('labels each plate at its middle', () => {
    const frame = toyFrame(grid, () => false)
    for (let c = 0; c < grid.count; c++) frame.plate[c] = grid.xyz[3 * c + 2] > 0 ? 0 : 1
    frame.plates.push({ ...frame.plates[0] })
    const plates = plateRegions(grid, frame, 'Cthonia')
    expect(plates.map((p) => p.name)).toEqual([
      `${plateName('Cthonia', 0)} Plate`,
      `${plateName('Cthonia', 1)} Plate`,
    ])
    // Farthest from the edge between them: at the poles.
    expect(Math.abs(grid.xyz[3 * plates[0].cell + 2])).toBeGreaterThan(0.99)
    expect(grid.xyz[3 * plates[1].cell + 2]).toBeLessThan(-0.99)
  })
})
