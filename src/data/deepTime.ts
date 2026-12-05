/**
 * Deep time: the Earth's surface and where places were, from 540 million
 * years ago to today, self-hosted (src/deeptime/atlas.ts). The maps are
 * Scotese & Wright's (2018) PALEOMAP PaleoDEMs, one every 5 million years,
 * carried along the PALEOMAP plate model's motions in between.
 */
import { createAtlas } from '../deeptime/atlas'
import { fetchFile, fetchJson, DAY } from '../lib/fetcher'
import { clamp } from '../lib/math'
import { dataUrl } from '../lib/selfHosted'

export type { MapInfo, PaleoPosition, Surface } from '../deeptime/atlas'

/** The oldest map: the start of the Cambrian. Earlier dates have no map. */
export const MAX_MA = 540

/** Bytes of a gzipped file in public/data (a server may already have unzipped it). */
async function gunzipped(path: string): Promise<ArrayBuffer> {
  const bytes = await (await fetchFile(dataUrl(path))).arrayBuffer()
  const head = new Uint8Array(bytes, 0, 2)
  if (head[0] !== 0x1f || head[1] !== 0x8b) return bytes
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Response(stream).arrayBuffer()
}

export const atlas = createAtlas({
  json: (path) => fetchJson(dataUrl(path), { ttlMs: DAY }),
  binary: gunzipped,
})

/**
 * Snaps a time to steps that move the plates less than the 1° maps show
 * (they move up to ~20 km in 100,000 years): 0.1 Myr until 10 Ma, then
 * 0.5 Myr, then 1 Myr from 100 Ma. Nearby slider positions share a map.
 */
export function snapMa(ma: number): number {
  const step = ma < 10 ? 0.1 : ma < 100 ? 0.5 : 1
  return clamp(Math.round(Math.round(ma / step) * step * 10) / 10, 0, MAX_MA)
}

/** What the surface was at a spot, from its height or depth then (m). */
export function landscape(height: number): string {
  if (height < -2000) return 'the deep ocean'
  // The shelf break, where shallow seas end, lies about 200 m down on today's coasts;
  // seas over flooded continents (Kansas's, 90 million years ago) could be deeper.
  if (height < -200) return 'a sea'
  if (height < 0) return 'a shallow sea'
  if (height < 200) return 'low-lying land'
  if (height < 1000) return 'uplands'
  return 'mountains'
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
] // prettier-ignore

export function periodAt(ma: number): Period | null {
  return PERIODS.find((p) => ma >= p.end && ma < p.start) ?? null
}
