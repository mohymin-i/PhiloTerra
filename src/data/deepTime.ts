/**
 * Plate-tectonic reconstructions from the GPlates Web Service (EarthByte,
 * University of Sydney; free, CORS-enabled), using the Müller et al. 2022
 * model, which covers 0–1000 Ma. Results never change, so they are cached
 * for a year, and times are snapped to steps so nearby slider positions
 * share requests.
 */
import type { FeatureCollection } from 'geojson'
import { DAY, fetchJson } from '../lib/fetcher'
import { clamp } from '../lib/math'
import { GEO_MAX_MA } from '../time/time'

const GWS = 'https://gws.gplates.org'
export const PLATE_MODEL = 'MULLER2022'
export const MAX_MA = 1000

/**
 * The warning shown for a time typed in beyond the slider's range (GEO_MAX_MA),
 * or null within it. Before ~500 Ma there are few ocean-floor records and
 * fewer fossils to pin the continents down, so reconstructions diverge.
 */
export function accuracyWarning(ma: number): string | null {
  if (ma > MAX_MA) {
    return `No plate reconstruction reaches back this far (the model stops at ${MAX_MA} million years ago), so the map shows today's continents.`
  }
  if (ma > GEO_MAX_MA) {
    return `Accuracy warning: before ${GEO_MAX_MA} million years ago, reconstructions are much less certain. Treat the continents' shapes and positions as a rough sketch.`
  }
  return null
}

/** Snap a time in Ma to 1/5/10 Ma steps depending on how far back it is. */
export function snapMa(ma: number): number {
  const step = ma < 10 ? 1 : ma < 100 ? 5 : 10
  return clamp(Math.round(ma / step) * step, 1, MAX_MA)
}

export function coastlines(ma: number): Promise<FeatureCollection> {
  return fetchJson<FeatureCollection>(
    `${GWS}/reconstruct/coastlines/?time=${snapMa(ma)}&model=${PLATE_MODEL}`,
    { ttlMs: 365 * DAY },
  )
}

/**
 * GPlates' answer for a point that no plate carried at that time (crust
 * younger than the date, such as Iceland or most ocean floor before 200 Ma).
 */
const NOT_ON_A_PLATE = 999.99

/** Where the ground at a present-day point was at `ma`, or null if not on a plate. */
export async function paleoPosition(
  lat: number,
  lon: number,
  ma: number,
): Promise<{ lat: number; lon: number } | null> {
  const url = `${GWS}/reconstruct/reconstruct_points/?points=${lon.toFixed(2)},${lat.toFixed(2)}&time=${snapMa(ma)}&model=${PLATE_MODEL}`
  const r = await fetchJson<{ coordinates?: [number, number][] }>(url, { ttlMs: 365 * DAY })
  const c = r.coordinates?.[0]
  if (!c || (c[0] === NOT_ON_A_PLATE && c[1] === NOT_ON_A_PLATE)) return null
  // Anything else off the globe is a malformed answer, not a place (a map marker would throw).
  if (!(Math.abs(c[1]) <= 90 && Math.abs(c[0]) <= 180)) {
    throw new Error(`GPlates returned an invalid position: ${c.join(', ')}`)
  }
  return { lon: c[0], lat: c[1] }
}

export interface Period {
  name: string
  start: number // Ma
  end: number
  note: string
}

/** Geologic periods (ICS chart 2023), with one line on what was happening. */
export const PERIODS: Period[] = [
  { name: 'Quaternary', end: 0, start: 2.58, note: 'Ice ages come and go; humans spread across the world.' },
  { name: 'Neogene', end: 2.58, start: 23.03, note: 'Grasslands spread; the first hominins appear in Africa.' },
  { name: 'Paleogene', end: 23.03, start: 66, note: 'Mammals diversify after the dinosaurs; India nears Asia.' },
  { name: 'Cretaceous', end: 66, start: 145, note: 'Flowering plants appear; ends with the asteroid impact.' },
  { name: 'Jurassic', end: 145, start: 201.4, note: 'Giant dinosaurs; the first birds; Pangaea splits apart.' },
  { name: 'Triassic', end: 201.4, start: 251.9, note: 'Life recovers from the great extinction; first dinosaurs.' },
  { name: 'Permian', end: 251.9, start: 298.9, note: 'The supercontinent Pangaea; ends in the largest extinction.' },
  { name: 'Carboniferous', end: 298.9, start: 358.9, note: 'Vast coal swamp forests; giant insects; first reptiles.' },
  { name: 'Devonian', end: 358.9, start: 419.2, note: 'The age of fishes; the first forests and four-legged animals.' },
  { name: 'Silurian', end: 419.2, start: 443.8, note: 'Plants and arthropods begin to colonise land.' },
  { name: 'Ordovician', end: 443.8, start: 485.4, note: 'Marine life diversifies; the first land plants.' },
  { name: 'Cambrian', end: 485.4, start: 538.8, note: 'The Cambrian explosion: most animal groups appear.' },
  { name: 'Ediacaran', end: 538.8, start: 635, note: 'The first large, complex multicellular organisms.' },
  { name: 'Cryogenian', end: 635, start: 720, note: '"Snowball Earth": ice may have reached the equator.' },
  { name: 'Tonian', end: 720, start: 1000, note: 'The supercontinent Rodinia; early eukaryotes.' },
] // prettier-ignore

export function periodAt(ma: number): Period | null {
  return PERIODS.find((p) => ma >= p.end && ma < p.start) ?? null
}
