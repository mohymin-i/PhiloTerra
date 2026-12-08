/**
 * Living-Earth data: earthquakes (USGS, live), volcanoes and sea depth
 * (self-hosted snapshots, see scripts/build-earth-data.ts), the names of
 * landforms (scripts/build-landforms.ts), land elevation (Open-Meteo),
 * species (iNaturalist) and a sea-level timeline.
 */
import type { FeatureCollection, LineString, Point } from 'geojson'
import { DAY, HOUR, MINUTE, fetchFile, fetchJson } from '../lib/fetcher'
import { distanceKm } from '../lib/geo'
import { clamp, interpolate } from '../lib/math'
import { dataUrl, loadOnce } from '../lib/selfHosted'
import { nowYear, withinDaysOfNow } from '../time/time'

// ---------------------------------------------------------------- earthquakes

export interface Quake {
  id: string
  mag: number
  /** USGS's description ("12 km SSW of Volcano, Hawaii"); some events have none. */
  place: string | null
  time: number
  lon: number
  lat: number
  depthKm: number
  url: string
}

interface UsgsCollection {
  features: {
    id: string
    properties: { mag: number | null; place: string | null; time: number; url: string }
    geometry: { coordinates: [number, number, number] }
  }[]
}

const USGS = 'https://earthquake.usgs.gov'

function toQuakes(c: UsgsCollection): Quake[] {
  return c.features
    .filter((f) => f.properties.mag != null)
    .map((f) => ({
      id: f.id,
      mag: f.properties.mag!,
      place: f.properties.place,
      time: f.properties.time,
      lon: f.geometry.coordinates[0],
      lat: f.geometry.coordinates[1],
      depthKm: f.geometry.coordinates[2],
      url: f.properties.url,
    }))
}

/** Whether a year is close enough to now for the live feed (the last 7 days). */
export const isLiveQuakeYear = (year: number) => withinDaysOfNow(year, 7)

/** Earthquakes to draw for a year: last week's M2.5+ now, else that year's M6+. */
export async function quakesForYear(year: number): Promise<Quake[]> {
  if (isLiveQuakeYear(year)) {
    const c = await fetchJson<UsgsCollection>(
      `${USGS}/earthquakes/feed/v1.0/summary/2.5_week.geojson`,
      { ttlMs: 10 * MINUTE },
    )
    return toQuakes(c)
  }
  const y = Math.floor(year)
  const url = `${USGS}/fdsnws/event/1/query?format=geojson&starttime=${y}-01-01&endtime=${y + 1}-01-01&minmagnitude=6`
  // Past years never change; the current year still does.
  const c = await fetchJson<UsgsCollection>(url, {
    ttlMs: y < Math.floor(nowYear()) ? 365 * DAY : HOUR,
  })
  return toQuakes(c)
}

/**
 * The strongest earthquakes within `radiusKm` from 1900 to the end of the
 * calendar year `until` (astronomical), or to now if `until` is null.
 */
export async function strongestQuakesNear(
  lat: number,
  lon: number,
  until: number | null,
  radiusKm = 300,
): Promise<Quake[]> {
  const url =
    `${USGS}/fdsnws/event/1/query?format=geojson&latitude=${lat.toFixed(2)}&longitude=${lon.toFixed(2)}` +
    `&maxradiuskm=${radiusKm}&minmagnitude=5&starttime=1900-01-01&orderby=magnitude&limit=8` +
    (until === null ? '' : `&endtime=${until + 1}-01-01`)
  return toQuakes(await fetchJson<UsgsCollection>(url, { ttlMs: 30 * DAY }))
}

// ---------------------------------------------------------------- volcanoes

export interface Volcano {
  id: number
  name: string
  /** The GVP's primary type (stratovolcano, caldera…), or null where it gives none. */
  type: string | null
  /**
   * Astronomical year of the last known eruption (its end, if it ran on), or
   * null if unknown. Some volcanoes have one without a dated eruption below.
   */
  lastEruption: number | null
  country: string | null
  lon: number
  lat: number
  /** The GVP's geological summary, shortened; null if it has none. */
  summary: string | null
  /** Its confirmed eruptions, oldest first (empty where none are dated). */
  eruptions: Eruption[]
}

export interface Eruption {
  /** Astronomical year it began. */
  start: number
  /** Year it ended: the same as `start` when the GVP gives no end. */
  end: number
  /** The start is dated only roughly (radiocarbon, ash layers) or bounded ("before 1570"). */
  approximate: boolean
}

/** As scripts/build-earth-data.ts writes it: [start], [start, end] or [start, end, 1] if rough. */
type EruptionRow = [number, number?, 1?]

type VolcanoRow = [
  number,
  string,
  string | null,
  number | null,
  string | null,
  number,
  number,
  string | null,
  EruptionRow[],
]

// ---------------------------------------------------------------- landforms

export type LandformKind =
  | 'mountains'
  | 'desert'
  | 'upland'
  | 'lowland'
  | 'valley'
  | 'wetland'
  | 'peninsula'
  | 'peak'
  | 'depression'
  | 'pass'

export interface LandformProperties {
  name: string
  kind: LandformKind
  /** What it is, in words: "Mountain range", "Salt pan". */
  what: string
  /** The zoom its name appears from. */
  minzoom: number
  /** Its English Wikipedia article, where it has one. */
  wiki?: string
  /** Peaks, depressions and passes: metres above (or below) sea level. */
  elevation?: number
}

/** Names of the world's ranges, deserts, plains, peaks…: a curve down each long area, a point for the rest. */
export type Landforms = FeatureCollection<LineString | Point, LandformProperties>

export function loadLandforms(): Promise<Landforms> {
  return fetchJson<Landforms>(dataUrl('earth/landforms.json'), { ttlMs: 30 * DAY })
}

export async function loadVolcanoes(): Promise<Volcano[]> {
  const rows = await fetchJson<VolcanoRow[]>(dataUrl('earth/volcanoes.json'), { ttlMs: 30 * DAY })
  return rows.map(([id, name, type, lastEruption, country, lon, lat, summary, eruptions]) => ({
    id,
    name,
    type,
    lastEruption,
    country,
    lon,
    lat,
    summary,
    eruptions: eruptions.map(([start, end = start, rough]) => ({
      start,
      end,
      approximate: rough === 1,
    })),
  }))
}

/** How far back an eruption still makes a volcano "recently active" on the map. */
export const RECENT_YEARS = 100

/**
 * A volcano at a moment, from its dated eruptions: erupting that year, or its
 * last eruption before. Years, not days: an eruption counts as going on
 * through the years it began and ended in.
 */
export function eruptionState(
  v: Volcano,
  year: number,
): { erupting: Eruption } | { last: Eruption } | null {
  const y = Math.floor(year)
  let last: Eruption | null = null
  for (const e of v.eruptions) {
    if (e.start > y) break
    if (e.end >= y) return { erupting: e }
    if (!last || e.end > last.end) last = e
  }
  return last && { last }
}

/** Had it erupted within RECENT_YEARS up to the year (or was it erupting then)? */
export function recentlyActive(v: Volcano, year: number): boolean {
  const state = eruptionState(v, year)
  if (!state) return false
  return 'erupting' in state || state.last.end >= Math.floor(year) - RECENT_YEARS
}

export function volcanoesNear(all: Volcano[], lat: number, lon: number, radiusKm = 150) {
  return all
    .map((v) => ({ ...v, distanceKm: distanceKm(lat, lon, v.lat, v.lon) }))
    .filter((v) => v.distanceKm <= radiusKm)
    .sort((a, b) => a.distanceKm - b.distanceKm)
}

// ---------------------------------------------------------------- elevation

/** Land elevation in metres (Copernicus DEM via Open-Meteo); 0 over the sea. */
export async function landElevation(lat: number, lon: number): Promise<number> {
  const r = await fetchJson<{ elevation: number[] }>(
    `https://api.open-meteo.com/v1/elevation?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}`,
    { ttlMs: 365 * DAY },
  )
  return r.elevation[0]
}

const GRID_ROWS = 721
const GRID_COLS = 1441
const elevationGrid = loadOnce(async () => {
  return new Int16Array(await fetchFile(dataUrl('earth/elevation.bin')))
})

/** Coarse (0.25°) elevation including sea depth, from the self-hosted ETOPO grid. */
export async function gridElevation(lat: number, lon: number): Promise<number> {
  const g = await elevationGrid()
  const r = clamp(Math.round((90 - lat) / 0.25), 0, GRID_ROWS - 1)
  const c = clamp(Math.round((lon + 180) / 0.25), 0, GRID_COLS - 1)
  return g[r * GRID_COLS + c]
}

/** Best elevation for a point (to 4 decimals, ~10 m): precise on land, coarse depth at sea. */
export async function elevationAt(
  latitude: number,
  longitude: number,
): Promise<{ metres: number; atSea: boolean }> {
  const lat = Number(latitude.toFixed(4))
  const lon = Number(longitude.toFixed(4))
  const land = await landElevation(lat, lon)
  if (land !== 0) return { metres: land, atSea: false }
  const coarse = await gridElevation(lat, lon)
  return coarse < 0 ? { metres: coarse, atSea: true } : { metres: 0, atSea: false }
}

// ---------------------------------------------------------------- sea level

/**
 * Global mean sea level relative to 2020 (m), approximate. After the last ice
 * age: a simplified deglaciation curve, level from about 2,000 years ago to
 * 1900 (within ~0.1 m: Kopp et al. 2016); 1900–2020: observed rise (IPCC AR6:
 * 0.20 m over 1901–2018, 3.7 mm a year lately); future: AR6's median
 * projections for intermediate emissions (SSP2-4.5: 0.20, 0.56 and 0.92 m
 * above 1995–2014), less the ~0.05 m risen between then and 2020.
 */
const SEA_LEVEL: [number, number][] = [
  [1950 - 26_000, -130],
  [1950 - 20_000, -125],
  [1950 - 16_000, -110],
  [1950 - 14_500, -95],
  [1950 - 12_000, -60],
  [1950 - 10_000, -40],
  [1950 - 8_000, -15],
  [1950 - 7_000, -5],
  [1950 - 6_000, -2],
  [1950 - 2_000, -0.2],
  [1900, -0.2],
  [2000, -0.07],
  [2020, 0],
  [2050, 0.15],
  [2100, 0.51],
  [2150, 0.87],
]
export const SEA_LEVEL_RANGE = [SEA_LEVEL[0][0], SEA_LEVEL[SEA_LEVEL.length - 1][0]] as const

/** Sea level relative to today (m), or null outside the curve's range. */
export function seaLevelAt(year: number): number | null {
  if (year < SEA_LEVEL_RANGE[0] || year > SEA_LEVEL_RANGE[1]) return null
  return interpolate(SEA_LEVEL, year)
}

// ---------------------------------------------------------------- species

export interface Species {
  id: number
  name: string
  commonName?: string
  group?: string
  count: number
  photo?: string
  photoCredit?: string
  url: string
}

interface InatResponse {
  results: {
    count: number
    taxon: {
      id: number
      name: string
      preferred_common_name?: string
      iconic_taxon_name?: string
      default_photo?: { square_url?: string; attribution?: string }
    }
  }[]
}

/** Most-observed species within `radiusKm`, from research-grade iNaturalist records. */
export async function speciesNear(lat: number, lon: number, radiusKm = 10): Promise<Species[]> {
  const url =
    `https://api.inaturalist.org/v1/observations/species_counts?lat=${lat.toFixed(2)}&lng=${lon.toFixed(2)}` +
    `&radius=${radiusKm}&quality_grade=research&per_page=18`
  const r = await fetchJson<InatResponse>(url, { ttlMs: 7 * DAY })
  return r.results.map(({ count, taxon: t }) => ({
    id: t.id,
    name: t.name,
    commonName: t.preferred_common_name,
    group: t.iconic_taxon_name,
    count,
    photo: t.default_photo?.square_url,
    photoCredit: t.default_photo?.attribution,
    url: `https://www.inaturalist.org/taxa/${t.id}`,
  }))
}
