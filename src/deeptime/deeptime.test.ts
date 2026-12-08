import { describe, expect, it } from 'vitest'
import {
  bracket,
  carryMap,
  decodeKeyMap,
  encodeKeyMap,
  HEIGHT,
  mapAt,
  pointLat,
  sampleMap,
  SIZE,
  WIDTH,
  type KeyMap,
} from './paleoMap'
import { ringContains, type PlatePolygon } from './polygons'
import { decodePlateRaster, encodePlateRaster, rasterCell, rasterizePolygons } from './plateRaster'
import {
  multiply,
  parseRotationFile,
  poleQuat,
  rotatePoint,
  rotationModel,
  slerp,
  totalRotation,
} from './rotations'
import { testAtlas as atlas } from './testAtlas'
import { data, fs } from '../worlds/testData'

const close = (a: { lat: number; lon: number }, lat: number, lon: number, tolerance = 0.01) => {
  expect(a.lat).toBeCloseTo(lat, -Math.log10(tolerance))
  // Longitude differences shrink towards the poles.
  const dLon = ((((a.lon - lon + 180) % 360) + 360) % 360) - 180
  expect(Math.abs(dLon * Math.cos((lat * Math.PI) / 180))).toBeLessThan(tolerance)
}

describe('rotations', () => {
  it('turns points about a pole, and composes and interpolates rotations', () => {
    // A quarter turn about the North Pole takes 0°, 0° to 0°, 90° E.
    close(rotatePoint(poleQuat(90, 0, 90), 0, 0), 0, 90)
    const half = slerp(poleQuat(90, 0, 0), poleQuat(90, 0, 90), 0.5)
    close(rotatePoint(half, 0, 0), 0, 45)
    close(rotatePoint(multiply(half, half), 0, 0), 0, 90)
  })

  it('reads a .rot file and chains plates down to the spin axis', () => {
    const model = rotationModel(
      parseRotationFile(
        [
          '999 0.0 0.0 0.0 0.0 000 !comment',
          '701 0.0 90.0 0.0 0.0 000 !Africa',
          '701 100.0 90.0 0.0 10.0 000 !',
          '201 0.0 90.0 0.0 0.0 701 !South America to Africa',
          '201 100.0 90.0 0.0 20.0 701 !',
        ].join('\n'),
      ),
    )
    // At 50 Ma: Africa has turned 5°, and South America 10° more on top of it.
    close(rotatePoint(totalRotation(model, 201, 50), 0, 0), 0, 15)
    // A plate the model doesn't know stays where it is.
    close(rotatePoint(totalRotation(model, 999_999, 50), 10, 20), 10, 20)
  })
})

describe('plate polygons', () => {
  it('finds points in rings that cross 180° or go round a pole', () => {
    const pacific: [number, number][] = [
      [10, 170],
      [10, -170],
      [-10, -170],
      [-10, 170],
    ]
    expect(ringContains(pacific, 0, 179)).toBe(true)
    expect(ringContains(pacific, 0, -175)).toBe(true)
    expect(ringContains(pacific, 0, 0)).toBe(false)
    const antarctica: [number, number][] = [0, 90, 180, 270].map((lon) => [-70, lon - 180])
    expect(ringContains(antarctica, -85, 33)).toBe(true)
    expect(ringContains(antarctica, -60, 33)).toBe(false)
  })

  it('stores which polygons hold each cell as runs, and reads them back', () => {
    const polygons: PlatePolygon[] = [
      { plate: 1, begin: Infinity, end: -Infinity, rings: [[[50, -10], [50, 10], [30, 10], [30, -10]]] },
      { plate: 2, begin: 100, end: -Infinity, rings: [[[40, 0], [40, 20], [20, 20], [20, 0]]] },
    ] // prettier-ignore
    const raster = rasterizePolygons(polygons, 360, 180)
    const back = decodePlateRaster(encodePlateRaster(raster).buffer as ArrayBuffer, raster.lists)
    expect(back.cells).toEqual(raster.cells)
    const at = (lat: number, lon: number) => back.lists[back.cells[rasterCell(back, lat, lon)]]
    expect(at(45, 0)).toEqual([0])
    expect(at(35, 5)).toEqual([0, 1])
    expect(at(25, 15)).toEqual([1])
    expect(at(0, 0)).toEqual([])
  })
})

describe('the known maps', () => {
  const index = JSON.parse(new TextDecoder().decode(fs.readFileSync(data('deeptime/index.json'))))
  const times: number[] = index.maps.map((m: { ma: number }) => m.ma)
  const load = async (ma: number): Promise<KeyMap> => {
    const stream = new Blob([
      fs.readFileSync(data(`deeptime/maps/${ma}.bin.gz`)) as Uint8Array<ArrayBuffer>,
    ])
      .stream()
      .pipeThrough(new DecompressionStream('gzip'))
    return decodeKeyMap(ma, await new Response(stream).arrayBuffer())
  }

  it('run every 5 million years from today to 540 Ma', () => {
    expect(times[0]).toBe(0)
    expect(times.at(-1)).toBe(540)
    expect(times.length).toBe(109)
    for (let i = 1; i < times.length; i++) expect(times[i] - times[i - 1]).toBeLessThan(5.5)
  })

  it('pick the two maps around a time', () => {
    expect(bracket(times, 0)).toEqual([0, 0])
    expect(bracket(times, 2)).toEqual([0, 1])
    expect(bracket(times, 5)).toEqual([1, 1])
    expect(bracket(times, 600)).toEqual([108, 108])
  })

  it('round-trip through their file format', async () => {
    const map = await load(150)
    const back = decodeKeyMap(150, encodeKeyMap(map.heights, map.plates).buffer as ArrayBuffer)
    expect(back.heights).toEqual(map.heights)
    expect(back.plates).toEqual(map.plates)
  })

  it('show a map unchanged on its own time, and blend continuously towards the next', async () => {
    const model = rotationModel(
      JSON.parse(new TextDecoder().decode(fs.readFileSync(data('deeptime/rotations.json')))).map(
        ([moving, fixed, flat]: [number, number, number[]]) => ({
          moving,
          fixed,
          poles: Array.from({ length: flat.length / 4 }, (_, i) => flat.slice(4 * i, 4 * i + 4)),
        }),
      ),
    )
    const [a, b] = await Promise.all([load(100), load(105)])
    const atA = mapAt(model, index.plates, a, b, 100)
    for (let i = 0; i < SIZE; i += 97) expect(atA[i]).toBeCloseTo(a.heights[i], 3)
    const atB = mapAt(model, index.plates, a, b, 105)
    for (let i = 0; i < SIZE; i += 97) expect(atB[i]).toBeCloseTo(b.heights[i], 3)
    // Halfway, each point is within the range of the heights around it in either map.
    const mid = mapAt(model, index.plates, a, b, 102.5)
    const range = (h: ArrayLike<number>) => {
      let [low, high] = [Infinity, -Infinity]
      for (let i = 0; i < h.length; i++) [low, high] = [Math.min(low, h[i]), Math.max(high, h[i])]
      return [low, high]
    }
    const [low, high] = range([...range(a.heights), ...range(b.heights)])
    const [midLow, midHigh] = range(mid)
    expect(midLow).toBeGreaterThanOrEqual(low)
    expect(midHigh).toBeLessThanOrEqual(high)
  })

  it('carried along their plates, foretell the next older map better than left in place', async () => {
    const model = rotationModel(
      JSON.parse(new TextDecoder().decode(fs.readFileSync(data('deeptime/rotations.json')))).map(
        ([moving, fixed, flat]: [number, number, number[]]) => ({
          moving,
          fixed,
          poles: Array.from({ length: flat.length / 4 }, (_, i) => flat.slice(4 * i, 4 * i + 4)),
        }),
      ),
    )
    // Land or sea on the same side in both, by area.
    const agreement = (x: ArrayLike<number>, y: ArrayLike<number>) => {
      let same = 0
      let all = 0
      for (let i = 0; i < SIZE; i++) {
        const w = Math.cos((pointLat(Math.floor(i / WIDTH)) * Math.PI) / 180)
        all += w
        if (x[i] > 0 === y[i] > 0) same += w
      }
      return same / all
    }
    // Today's map carried back 50 Myr against the PaleoDEM of then (the same frame:
    // the maps were drawn on this plate model).
    const [now, then] = await Promise.all([load(0), load(50)])
    const carried = agreement(carryMap(model, index.plates, now, 50), then.heights)
    const still = agreement(now.heights, then.heights)
    expect(carried).toBeGreaterThan(0.88)
    expect(carried - still).toBeGreaterThan(0.08)
  })
})

describe('the atlas', () => {
  // The GPlates Web Service's answers for the same model (gws.gplates.org,
  // reconstruct_points, model=PALEOMAP), as [lon, lat]; null: no plate then.
  const GWS: [string, number, number, Record<number, [number, number] | null>][] = [
    ['London', 51.51, -0.13, { 50: [-2.5998, 47.2868], 250: [14.4277, 15.0022], 530: [85.2266, -83.6678] }],
    ['Mumbai', 19.08, 72.88, { 50: [62.8215, -4.3312], 150: [29.2214, -31.849], 400: [131.872, -53.6009] }],
    ['Sydney', -33.87, 151.21, { 150: [86.4175, -76.6831], 530: [-149.6805, 16.9923] }],
    ['New York', 40.71, -74.01, { 250: [-8.734, 2.5466], 400: [-21.2359, -44.4996] }],
    ['Cape Town', -33.92, 18.42, { 150: [-18.4779, -39.9609], 530: [-142.4265, -35.4796] }],
    ['Tokyo', 35.7, 139.7, { 150: [142.4365, 42.5516], 250: null }],
    ['Reykjavík', 64.1, -21.9, { 50: null }],
  ] // prettier-ignore

  it('puts places where the GPlates Web Service does', async () => {
    for (const [, lat, lon, answers] of GWS) {
      for (const [ma, answer] of Object.entries(answers)) {
        const p = await atlas.paleoPosition(lat, lon, Number(ma))
        if (answer === null) expect(p.kind).not.toBe('moved')
        else if (p.kind !== 'moved') throw new Error(`${lat}, ${lon} has no position at ${ma} Ma`)
        else close(p, answer[1], answer[0], 0.001)
      }
    }
  })

  it('says when young ground formed: Iceland, 15 million years ago', async () => {
    expect(await atlas.paleoPosition(64.1, -21.9, 50)).toEqual({ kind: 'younger', formedMa: 15 })
  })

  it('finds the present-day place under a point of an ancient map', async () => {
    let tried = 0
    let back = 0
    for (const ma of [20, 90, 250, 450]) {
      for (let lat = -60; lat <= 70; lat += 10) {
        for (let lon = -180; lon < 180; lon += 15) {
          const p = await atlas.paleoPosition(lat, lon, ma)
          if (p.kind !== 'moved') continue
          tried++
          const today = await atlas.presentPosition(p.lat, p.lon, ma)
          if (today && Math.abs(today.lat - lat) < 1e-6 && Math.abs(today.lon - lon) < 1e-6) back++
        }
      }
    }
    // A few lie where two reconstructed plates overlap, and come back as the other's ground.
    expect(tried).toBeGreaterThan(300)
    expect(back / tried).toBeGreaterThan(0.97)
    // Rome, 250 million years ago, at 1.7° N, 22.7° E.
    const rome = await atlas.presentPosition(1.665, 22.664, 250)
    expect(rome?.lat).toBeCloseTo(41.9, 2)
    expect(rome?.lon).toBeCloseTo(12.5, 2)
    // The Tethys Ocean's floor, 250 million years ago, is gone.
    expect(await atlas.presentPosition(10, 80, 250)).toBeNull()
  })

  /** The height then of a present-day place, and its latitude. */
  async function then(lat: number, lon: number, ma: number) {
    const p = await atlas.paleoPosition(lat, lon, ma)
    if (p.kind !== 'moved') throw new Error(`${lat}, ${lon} has no position at ${ma} Ma`)
    return { lat: p.lat, height: sampleMap((await atlas.surfaceAt(ma)).heights, p.lat, p.lon) }
  }

  it('agrees with the geologic record', async () => {
    // Britain's Coal Measures grew in equatorial swamp forests.
    const newcastle = await then(54.97, -1.61, 310)
    expect(Math.abs(newcastle.lat)).toBeLessThan(10)
    expect(newcastle.height).toBeGreaterThan(0)
    // The Late Ordovician ice sheet lay over North Africa, then near the South Pole.
    expect((await then(25.5, 9.0, 445)).lat).toBeLessThan(-60)
    // India was still south of the equator as it neared Asia.
    expect((await then(19.08, 72.88, 50)).lat).toBeLessThan(0)
    // Kansas lay under the Western Interior Seaway.
    expect((await then(38.5, -98.5, 90)).height).toBeLessThan(0)
  })

  /** Land's share of the surface, and the largest landmass's share of the land. */
  async function landmasses(ma: number) {
    const { heights } = await atlas.surfaceAt(ma)
    const area = (i: number) =>
      Math.max(Math.cos((pointLat(Math.floor(i / WIDTH)) * Math.PI) / 180), 0.004)
    let land = 0
    let all = 0
    let largest = 0
    const seen = new Uint8Array(SIZE)
    for (let i = 0; i < SIZE; i++) {
      all += area(i)
      if (heights[i] <= 0 || seen[i]) continue
      let size = 0
      const stack = [i]
      seen[i] = 1
      while (stack.length) {
        const j = stack.pop()!
        size += area(j)
        const row = Math.floor(j / WIDTH)
        const col = j % WIDTH
        const around = [
          row * WIDTH + ((col + 1) % WIDTH),
          row * WIDTH + ((col + WIDTH - 1) % WIDTH),
        ]
        if (row > 0) around.push(j - WIDTH)
        if (row < HEIGHT - 1) around.push(j + WIDTH)
        for (const k of around) {
          if (seen[k] || heights[k] <= 0) continue
          seen[k] = 1
          stack.push(k)
        }
      }
      land += size
      largest = Math.max(largest, size)
    }
    return { land: land / all, largest: largest / land }
  }

  it('has as much land as today, and one supercontinent at 250 Ma', async () => {
    // Earth's land is 29% of its surface (the maps leave out Antarctica's ice).
    const today = await landmasses(0)
    expect(today.land).toBeGreaterThan(0.26)
    expect(today.land).toBeLessThan(0.31)
    expect(today.largest).toBeLessThan(0.6)
    expect((await landmasses(250)).largest).toBeGreaterThan(0.95)
    expect((await landmasses(100)).largest).toBeLessThan(0.6)
  })
})
