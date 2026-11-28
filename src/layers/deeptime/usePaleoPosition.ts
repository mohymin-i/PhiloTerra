import { paleoPosition } from '../../data/deepTime'
import { coordKey } from '../../lib/geo'
import { useQuery } from '../../lib/useQuery'
import type { Place } from '../../state/store'

/** Where a place's ground was `ma` million years ago (shared by the panel and the map marker). */
export function usePaleoPosition(place: Place | null, ma: number) {
  const key = place ? `paleo:${coordKey(place, 2)}:${ma}` : null
  return useQuery(key, () => paleoPosition(place!.lat, place!.lon, ma))
}
