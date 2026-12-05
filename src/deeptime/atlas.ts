/**
 * The deep-time atlas: the known maps, the plate model and the present-day
 * plate raster from public/data/deeptime (scripts/build-deeptime-data.ts),
 * loaded on first use, and what the app asks of them: the surface at any
 * time, and where a present-day place was then.
 *
 * Files come through an `AtlasSource`, so tests can read them from disk.
 */
import { bracket, decodeKeyMap, HEIGHT, mapAt, WIDTH, type KeyMap } from './paleoMap'
import { decodePlateRaster, rasterCell, type PlateRaster } from './plateRaster'
import {
  inverse,
  rotatePoint,
  rotationModel,
  totalRotation,
  type Quat,
  type RotationModel,
} from './rotations'

export interface AtlasSource {
  json<T>(path: string): Promise<T>
  /** A file's bytes, unzipped if it was gzipped. */
  binary(path: string): Promise<ArrayBuffer>
}

export interface MapInfo {
  ma: number
  /** Its stage, as Scotese & Wright name it ("Late Jurassic"). */
  name: string
}

interface AtlasIndex {
  maps: MapInfo[]
  plates: number[]
  /** Each polygon's plate, and when its crust appeared and went (null: open-ended). */
  polygons: [number, number | null, number | null][]
  lists: number[][]
}

/** The surface at a time: heights (m, relative to the sea of the time) on the 1° grid. */
export interface Surface {
  ma: number
  heights: Float32Array
  /** The known maps it was drawn from (the same one twice on a map's own time). */
  younger: MapInfo
  older: MapInfo
}

/** Where a present-day place was at a time, or why the plate model can't say. */
export type PaleoPosition =
  | { kind: 'moved'; lat: number; lon: number }
  /** Its crust formed after the time, `formedMa` million years ago. */
  | { kind: 'younger'; formedMa: number }
  /** The plate model doesn't carry the spot back in time. */
  | { kind: 'untraced' }

/** Shares a load until it fails, then tries again on the next call. */
function once<T>(load: () => Promise<T>): () => Promise<T> {
  let pending: Promise<T> | null = null
  return () => {
    if (!pending) {
      const p = load()
      pending = p
      p.catch(() => {
        if (pending === p) pending = null
      })
    }
    return pending
  }
}

/** Keeps the last `size` results by key, forgetting failures. */
function recent<T>(size: number, load: (key: number) => Promise<T>): (key: number) => Promise<T> {
  const kept = new Map<number, Promise<T>>()
  return (key) => {
    let p = kept.get(key)
    if (p) {
      kept.delete(key)
    } else {
      p = load(key)
      p.catch(() => {
        if (kept.get(key) === p) kept.delete(key)
      })
    }
    kept.set(key, p)
    while (kept.size > size) kept.delete(kept.keys().next().value!)
    return p
  }
}

export function createAtlas(source: AtlasSource) {
  const index = once(() => source.json<AtlasIndex>('deeptime/index.json'))
  const model = once<RotationModel>(async () => {
    const raw = await source.json<[number, number, number[]][]>('deeptime/rotations.json')
    return rotationModel(
      raw.map(([moving, fixed, flat]) => {
        const poles: [number, number, number, number][] = []
        for (let i = 0; i < flat.length; i += 4) {
          poles.push([flat[i], flat[i + 1], flat[i + 2], flat[i + 3]])
        }
        return { moving, fixed, poles }
      }),
    )
  })
  const raster = once<PlateRaster>(async () => {
    const [bytes, { lists }] = await Promise.all([source.binary('deeptime/plates.bin.gz'), index()])
    return decodePlateRaster(bytes, lists)
  })
  const keyMap = recent<KeyMap>(8, async (ma) =>
    decodeKeyMap(ma, await source.binary(`deeptime/maps/${ma}.bin.gz`)),
  )
  const surface = recent<Surface>(4, async (ma) => {
    const [{ maps, plates }, rotations] = await Promise.all([index(), model()])
    const [a, b] = bracket(
      maps.map((m) => m.ma),
      ma,
    )
    const [younger, older] = await Promise.all([keyMap(maps[a].ma), keyMap(maps[b].ma)])
    return {
      ma,
      heights: mapAt(rotations, plates, younger, older, ma),
      younger: maps[a],
      older: maps[b],
    }
  })

  /** The polygon a present-day point lies in at a time (its crust existing then), and all it lies in. */
  async function polygonsAt(lat: number, lon: number, ma: number) {
    const [{ polygons }, r] = await Promise.all([index(), raster()])
    const list = r.lists[r.cells[rasterCell(r, lat, lon)]].map((i) => polygons[i])
    const live = list.find(
      ([, begin, end]) => ma <= (begin ?? Infinity) && ma >= (end ?? -Infinity),
    )
    return { live, list }
  }

  return {
    /** The known maps, youngest first. */
    maps: async () => (await index()).maps,
    surfaceAt: surface,

    async paleoPosition(lat: number, lon: number, ma: number): Promise<PaleoPosition> {
      const [{ live, list }, rotations] = await Promise.all([polygonsAt(lat, lon, ma), model()])
      if (live)
        return { kind: 'moved', ...rotatePoint(totalRotation(rotations, live[0], ma), lat, lon) }
      // The oldest of its polygons that begins after the time says when the crust formed.
      const formed = Math.max(...list.map(([, begin]) => begin ?? -Infinity).filter((b) => b < ma))
      return formed > 0 ? { kind: 'younger', formedMa: formed } : { kind: 'untraced' }
    },

    /**
     * The present-day place whose ground lay at a point `ma` million years ago:
     * paleoPosition run backwards. Each plate is turned back to today from the
     * point, and the plate whose own present-day crust it lands on (crust that
     * existed then) is the one that was there. Null when no plate's is: ground
     * since lost, or ocean floor the plate model doesn't carry.
     */
    async presentPosition(lat: number, lon: number, ma: number) {
      const [{ plates, maps }, rotations] = await Promise.all([index(), model()])
      const found: { plate: number; lat: number; lon: number }[] = []
      for (const plate of plates) {
        const back: Quat = inverse(totalRotation(rotations, plate, ma))
        const today = rotatePoint(back, lat, lon)
        const { live } = await polygonsAt(today.lat, today.lon, ma)
        if (live?.[0] === plate) found.push({ plate, ...today })
      }
      if (found.length < 2) return found[0] ?? null
      // Where reconstructed plates overlap, the nearest known map says which was there.
      const [a, b] = bracket(
        maps.map((m) => m.ma),
        ma,
      )
      const nearest = await keyMap(ma - maps[a].ma <= maps[b].ma - ma ? maps[a].ma : maps[b].ma)
      const row = Math.min(Math.max(Math.round(90 - lat), 0), HEIGHT - 1)
      const col = ((Math.round(lon + 180) % WIDTH) + WIDTH) % WIDTH
      const drawn = plates[nearest.plates[row * WIDTH + col]]
      return found.find((f) => f.plate === drawn) ?? found[0]
    },

    /** Loads the files every first view needs (not the maps). */
    preload: () => Promise.all([index(), model(), raster()]),
  }
}

export type Atlas = ReturnType<typeof createAtlas>
