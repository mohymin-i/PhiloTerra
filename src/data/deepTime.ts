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
  const bytes = await fetchFile(dataUrl(path))
  const head = new Uint8Array(bytes, 0, 2)
  if (head[0] !== 0x1f || head[1] !== 0x8b) return bytes
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Response(stream).arrayBuffer()
}

export const atlas = createAtlas({
  json: (path) => fetchJson(dataUrl(path), { ttlMs: DAY }),
  binary: gunzipped,
})

/** "66 million years ago", "2.5 million years ago", "300,000 years ago". */
export function ago(ma: number): string {
  if (ma >= 1) return `${ma >= 10 ? Math.round(ma) : Number(ma.toFixed(1))} million years ago`
  return `${(Math.round(ma * 100) * 10_000).toLocaleString('en')} years ago`
}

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
