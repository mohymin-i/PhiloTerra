/** The shipped coastlines, against what is well established about them. */
import { beforeAll, describe, expect, it } from 'vitest'
import { createCoastlines, type MappedCoasts } from '../data/coastlines'
import { inPart, polygonParts } from '../lib/polygons'
import { UNIT_SYSTEMS } from '../lib/units'
import { data, fs } from '../worlds/testData'
import { heightCode, heightOf, HIGH, SEA_CODES } from './grids'
import { COAST_NOTES, coastlinesCaveat } from './notes'
import { TILE_SIZE } from './render'

const coasts = createCoastlines({
  json: async (path) => JSON.parse(new TextDecoder().decode(fs.readFileSync(data(path)))),
  binary: (path) =>
    new Response(
      new Blob([new Uint8Array(fs.readFileSync(data(path)))])
        .stream()
        .pipeThrough(new DecompressionStream('gzip')),
    ).arrayBuffer(),
})
const at = (lat: number, lon: number, yearsAgo: number) => coasts.changeAt(lat, lon, yearsAgo)

describe('height codes', () => {
  it('keep heights to a metre near the shore, and the sea apart from land', () => {
    for (const m of [-149.2, -50.7, -0.3, 0.2, 12.9, 39.9]) {
      expect(Math.abs(heightOf(heightCode(m)) - m)).toBeLessThanOrEqual(0.51)
    }
    for (const m of [-229, -180, 41, 100, 300]) {
      expect(Math.abs(heightOf(heightCode(m)) - m)).toBeLessThanOrEqual(3.5)
    }
    expect(heightCode(-0.1)).toBeLessThan(SEA_CODES)
    expect(heightCode(0)).toBe(SEA_CODES)
    expect(heightCode(8000)).toBe(HIGH)
    expect(heightOf(heightCode(-4000))).toBeLessThan(-300)
  })
})

describe('modelled coastlines', () => {
  it('flood the land bridges when they are known to have flooded', async () => {
    // Doggerland by about 8,200–8,000 years ago, Beringia about 11,000, Bass Strait about 14,000.
    expect(await at(54.8, 2.5, 10_000)).toBe('land')
    expect(await at(54.8, 2.5, 7_500)).toBeNull()
    expect(await at(66, -169, 13_000)).toBe('land')
    expect(await at(66, -169, 10_000)).toBeNull()
    expect(await at(-39.8, 146, 20_000)).toBe('land')
    expect(await at(-39.8, 146, 11_000)).toBeNull()
  })

  it('leave the deep sea alone, however low the sea stood', async () => {
    for (const [lat, lon] of [
      [50, -16],
      [45, -8],
      [62, -30],
      [40, 5],
      [50, -140],
      [10, -140],
    ]) {
      for (const ago of [20_000, 22_000, 26_000]) expect(await at(lat, lon, ago)).toBeNull()
    }
  })

  it('put northern shores under the sea as the ice let go of the ground', async () => {
    expect(await at(63.85, 20, 8_000)).toBe('sea')
    // The highest shore by the Gulf of Bothnia is about 286 m above today's; it was 100 m or so 6,000 years ago.
    const { seaLevel } = await coasts.earthAt(6_000)
    expect(seaLevel(63.8, 20.3)).toBeGreaterThan(75)
    expect(seaLevel(63.8, 20.3)).toBeLessThan(125)
  })

  it('cover Scandinavia and Canada with ice at its height, and not Siberia or London', async () => {
    for (const [lat, lon] of [
      [60, 11],
      [59.9, 17.6],
      [58, -80],
      [51, -100],
    ]) {
      expect(await at(lat, lon, 20_000)).toBe('ice')
      expect(await at(lat, lon, 5_000)).not.toBe('ice')
    }
    expect(await at(62, 130, 20_000)).toBeNull()
    expect(await at(51.5, -0.3, 20_000)).toBeNull()
  })

  it("keep today's coasts far from the ice in history, but not the Caspian's or polders'", async () => {
    for (const [lat, lon] of [
      [41.7, 12.2],
      [1.3, 104.2],
      [-34, 151.3],
      [45, 50],
      [52.5, 4.8],
    ]) {
      for (const ago of [1000, 3000, 5000]) expect(await at(lat, lon, ago)).toBeNull()
    }
  })

  it('reach back before the ice models on the global mean', async () => {
    const low = await coasts.earthAt(140_000)
    expect(low.ice).toBeNull()
    expect(low.seaLevel(0, 0)).toBeLessThan(-80)
    // The last interglacial, about 125,000 years ago, was a little warmer than today.
    expect((await coasts.earthAt(125_000)).seaLevel(0, 0)).toBeGreaterThan(-15)
  })

  it('draw a tile only where something differs', async () => {
    expect(await coasts.tile(20_000, 6, 0, 32)).toBeNull()
    const north = await coasts.tile(10_000, 5, 16, 10)
    expect(north).toHaveLength(TILE_SIZE * TILE_SIZE * 4)
  })
})

describe('mapped coasts', () => {
  let mapped: MappedCoasts
  beforeAll(async () => {
    mapped = await coasts.mapped()
  })
  const kindAt = (lat: number, lon: number, year: number) =>
    mapped.features
      .filter((f) => f.properties.from <= year && year < f.properties.to)
      .find((f) => polygonParts(f.geometry).some((rings) => inPart(lon, lat, rings)))?.properties
      .kind ?? null

  it('drain the polders in the years they ran dry', () => {
    const dry: [string, number, number, number][] = [
      ['Wieringerwerf', 52.85, 5.02, 1930],
      ['Emmeloord', 52.71, 5.75, 1942],
      ['Dronten', 52.52, 5.72, 1957],
      ['Zeewolde', 52.33, 5.45, 1968],
    ]
    for (const [town, lat, lon, year] of dry) {
      expect(kindAt(lat, lon, 1900), town).toBe('sea')
      expect(kindAt(lat, lon, year + 1), town).toBeNull()
    }
    // The last one was still a lake while the one before it was dry.
    expect(kindAt(52.33, 5.35, 1960)).toBe('sea')
  })

  it('open the gulfs that silted up, and fill the Aral Sea', () => {
    expect(kindAt(37.56, 27.32, -500)).toBe('sea')
    expect(kindAt(37.56, 27.32, 1500)).toBeNull()
    expect(kindAt(44.6, 60, 1955)).toBe('sea')
    expect(kindAt(44.6, 60, 2000)).toBeNull()
  })
})

describe('notes on the map', () => {
  it('name what the model draws, for the years it draws it', async () => {
    for (const note of COAST_NOTES) {
      if (!note.drawn) continue
      // From the ice models' span on; the first and last moments, and between.
      for (const year of [note.from, (note.from + note.to) / 2, note.to - 1]) {
        expect(await at(note.lat, note.lon, 1950 - year), `${note.name} ${year}`).toBe(note.drawn)
      }
    }
  })

  it('warn about the model in pre-history, and more the further back', () => {
    const metric = UNIT_SYSTEMS.metric.units
    expect(coastlinesCaveat(-18_050, -125, metric)).toContain('125 m lower')
    expect(coastlinesCaveat(-48_050, null, metric)).toContain('disagree')
    expect(coastlinesCaveat(-398_050, -20, metric)).toContain('average sea level')
    expect(coastlinesCaveat(1500, 0, metric)).toBeNull()
  })
})
