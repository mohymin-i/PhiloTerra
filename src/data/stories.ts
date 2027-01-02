/** What the stories' maps add to the borders, self-hosted in public/data/stories/ (scripts/build-stories-data.ts). */
import type { Feature, FeatureCollection, MultiPolygon, Polygon } from 'geojson'
import { fetchJson } from '../lib/fetcher'
import { dataUrl } from '../lib/selfHosted'

export interface StoryLand {
  /** For each step, the land won since the one before; null where there was none. */
  gained: (Feature<MultiPolygon> | null)[]
}

export const loadStoryLand = (id: string) => fetchJson<StoryLand>(dataUrl(`stories/${id}.json`))

/** The 50 states of the USA and the District of Columbia. */
export type UsStates = FeatureCollection<Polygon | MultiPolygon, { name: string }>

export const loadUsStates = () => fetchJson<UsStates>(dataUrl('stories/us-states.json'))
