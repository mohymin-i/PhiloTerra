/**
 * How farming spread across western Eurasia, self-hosted in
 * public/data/prehistory/farming.json (traced by scripts/build-farming-data.ts
 * from Gronenborn, Horejs et al.'s map of 9600 to 4000 BCE). Farming also began
 * on its own elsewhere (China, New Guinea, the Americas), which the map leaves out.
 */
import type { FeatureCollection, MultiPolygon, Polygon } from 'geojson'
import { DAY, fetchJson } from '../lib/fetcher'
import { inPart, polygonParts } from '../lib/polygons'
import { dataUrl, loadOnce } from '../lib/selfHosted'

export interface FarmingArea {
  /** Who the first farmers here were. */
  culture: string
  /** The years (astronomical) farming spread across the area, from its first places to its last; the same if dated once. */
  from: number
  to: number
}
export type FarmingMap = FeatureCollection<Polygon | MultiPolygon, FarmingArea>

export const FARMING_COLOR = '#5d9732'
/** The map's first year: 9600 BCE. */
export const FARMING_FROM = -9599

export const loadFarming = loadOnce(() =>
  fetchJson<FarmingMap>(dataUrl('prehistory/farming.json'), { ttlMs: DAY }),
)

/** The area a place is in, whether or not farming had reached it yet; null where the map has none. */
export function farmingAt(map: FarmingMap, lat: number, lon: number): FarmingArea | null {
  const found = map.features.find((f) =>
    polygonParts(f.geometry).some((part) => inPart(lon, lat, part)),
  )
  return found?.properties ?? null
}

const bce = (year: number) => 1 - year

/** What the map says of a place in a year. */
export function farmingText({ culture, from, to }: FarmingArea, year: number): string {
  const when =
    from === to ? `about ${bce(from)} BCE` : `between about ${bce(from)} and ${bce(to)} BCE`
  if (year < from) return `Farming had not reached here yet. It came by ${when} (${culture}).`
  if (year < to) return `Farming was spreading through this area, ${when} (${culture}).`
  return `Farming had reached here by ${when} (${culture}).`
}
