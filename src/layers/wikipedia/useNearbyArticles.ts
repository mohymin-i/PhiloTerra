import { coordKey } from '../../lib/geo'
import { useQuery } from '../../lib/useQuery'
import { nearbyArticles } from '../../lib/wiki'
import type { Place } from '../../state/store'

/** Shared by the panel and the map layer; the fetcher de-duplicates the request. */
export function useNearbyArticles(place: Place | null) {
  const key = place ? `articles:${coordKey(place, 3)}` : null
  return useQuery(key, () => nearbyArticles(place!.lat, place!.lon))
}
