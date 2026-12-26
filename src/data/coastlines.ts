/**
 * The coastlines of other times, self-hosted (scripts/build-coastlines-data.ts):
 * modelled ones from today's heights, the sea level of the time against each
 * spot's ground, and the ice sheets; and mapped ones, where rivers and people
 * moved the shore.
 */
import type { FeatureCollection, MultiPolygon, Polygon } from 'geojson'
import {
  bracket,
  OVERVIEW_CELLS,
  TILE_CELLS,
  TILE_DEG,
  TILE_MARGIN,
  TILE_WIDTH,
  type CoastlinesIndex,
} from '../coastlines/grids'
import {
  changeAt,
  coastGrid,
  pastEarth,
  renderCoasts,
  tileBounds,
  type Change,
  type CoastGrid,
  type PastEarth,
} from '../coastlines/render'
import { DAY, fetchJson } from '../lib/fetcher'
import { interpolate } from '../lib/math'
import { dataUrl, gunzipped, loadOnce } from '../lib/selfHosted'

/** Where a mapped coast is from: the Dutch atlas, the Ancient World Mapping Center, the Aral Sea's levels. */
export type CoastMap = 'netherlands' | 'awmc' | 'aral'

export interface MappedCoasts {
  /** The area the Dutch maps cover. */
  netherlands: (Polygon | MultiPolygon)[]
  /** Sea and land that today's map doesn't show, `from` a year up to `to`. */
  features: FeatureCollection<
    Polygon | MultiPolygon,
    { kind: 'sea' | 'land'; map: CoastMap; from: number; to: number }
  >['features']
}

/** The first of the Dutch maps (5500 BCE): from here on they stand in for the model there. */
export const DUTCH_MAPS_FROM = -5499

/** Moments with sea-level grids for every spot, and with ice sheets, reach back this far (years before 1950). */
export const MODEL_REACH = 80_000

export function createCoastlines(files: {
  json: <T>(path: string) => Promise<T>
  binary: (path: string) => Promise<ArrayBuffer>
}) {
  const index = loadOnce(() => files.json<CoastlinesIndex>('coastlines/index.json'))
  const mapped = loadOnce(() => files.json<MappedCoasts>('coastlines/mapped.json'))

  /** Loads each file once, and forgets those not used for longest. */
  function keeping<T>(most: number, load: (name: string) => Promise<T>) {
    const kept = new Map<string, () => Promise<T>>()
    return (name: string): Promise<T> => {
      const get = kept.get(name) ?? loadOnce(() => load(name))
      kept.delete(name)
      kept.set(name, get)
      if (kept.size > most) kept.delete(kept.keys().next().value!)
      return get()
    }
  }

  const seaGrid = keeping(
    8,
    async (bp) => new Int16Array(await files.binary(`coastlines/sea/${bp}.bin.gz`)),
  )
  const iceGrid = keeping(
    4,
    async (bp) => new Uint8Array(await files.binary(`coastlines/ice/${bp}.bin.gz`)),
  )

  async function heights(name: string, width: number, west: number, north: number, step: number) {
    const codes = new Uint8Array(await files.binary(`coastlines/heights/${name}.bin.gz`))
    // Stored as each cell less the one before it in its row.
    for (let i = 0; i < codes.length; i++) if (i % width !== 0) codes[i] += codes[i - 1]
    return coastGrid({ codes, width, height: codes.length / width, west, north, step })
  }
  const overview = loadOnce(() => {
    const step = 1 / OVERVIEW_CELLS
    return heights('earth', 360 * OVERVIEW_CELLS, -180 + step / 2, 90 - step / 2, step)
  })
  const heightTile = keeping(48, (name) => {
    const [row, col] = name.split('_').map(Number)
    const step = 1 / TILE_CELLS
    const margin = (TILE_MARGIN - 0.5) * step
    return heights(
      name,
      TILE_WIDTH,
      col * TILE_DEG - 180 - margin,
      90 - row * TILE_DEG + margin,
      step,
    )
  })

  /** The Earth `bp` years before 1950. */
  async function earthAt(bp: number): Promise<PastEarth> {
    const { sea, ice, mean } = await index()
    const at = bracket(sea, bp)
    if (!at) return pastEarth(interpolate(mean, bp), null)
    const iceAt = bracket(ice, bp)!
    const [seaAfter, seaBefore, iceAfter, iceBefore] = await Promise.all([
      seaGrid(String(at[0])),
      seaGrid(String(at[1])),
      iceGrid(String(iceAt[0])),
      iceGrid(String(iceAt[1])),
    ])
    return pastEarth(
      { after: seaAfter, before: seaBefore, t: at[2] },
      { after: iceAfter, before: iceBefore, t: iceAt[2] },
    )
  }

  const tileName = (lat: number, lon: number) =>
    `${Math.min(17, Math.floor((90 - lat) / TILE_DEG))}_${Math.min(35, Math.floor((lon + 180) / TILE_DEG))}`

  async function gridFor(lat: number, lon: number): Promise<CoastGrid | null> {
    const name = tileName(lat, lon)
    return (await index()).tiles.includes(name) ? heightTile(name) : null
  }

  return {
    index,
    mapped,
    earthAt,
    /** What today's map gets wrong about a spot, `bp` years before 1950. */
    async changeAt(lat: number, lon: number, bp: number): Promise<Change> {
      const [earth, grid] = await Promise.all([earthAt(bp), gridFor(lat, lon)])
      return changeAt(earth, grid, lat, lon)
    },
    /** A map tile's pixels, or null when nothing in it differs from today. */
    async tile(bp: number, z: number, x: number, y: number) {
      const earth = await earthAt(bp)
      const dutch = 1950 - bp >= DUTCH_MAPS_FROM ? (await mapped()).netherlands : []
      if (z <= OVERVIEW_MAX_ZOOM) {
        const grid = await overview()
        return renderCoasts(earth, () => grid, z < 3 ? [] : dutch, z, x, y)
      }
      const { west, east, north, south } = tileBounds(z, x, y)
      const { tiles } = await index()
      const grids = new Map<string, CoastGrid>()
      const wanted = new Set<string>()
      for (let lat = north; ; lat = Math.max(south, lat - TILE_DEG)) {
        for (let lon = west; ; lon = Math.min(east - 1e-9, lon + TILE_DEG)) {
          wanted.add(tileName(lat, lon))
          if (lon >= east - 1e-9) break
        }
        if (lat <= south) break
      }
      await Promise.all(
        [...wanted]
          .filter((name) => tiles.includes(name))
          .map(async (name) => grids.set(name, await heightTile(name))),
      )
      const near = west < 7.5 && east > 3 && north > 50.5 && south < 54 ? dutch : []
      return renderCoasts(earth, (lat, lon) => grids.get(tileName(lat, lon)) ?? null, near, z, x, y)
    },
  }
}

/** Up to this zoom the whole Earth's coarse grid is as sharp as the screen. */
const OVERVIEW_MAX_ZOOM = 3
/** Past this zoom MapLibre stretches the tiles: the heights are averages over 2 km. */
export const COAST_MAX_ZOOM = 9

export const coastlines = createCoastlines({
  json: (path) => fetchJson(dataUrl(path), { ttlMs: DAY }),
  binary: gunzipped,
})
