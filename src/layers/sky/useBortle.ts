import { useQuery } from '../../lib/useQuery'
import { bortleAt } from '../../sky/skyglow'
import type { Place } from '../../state/store'

/** Today's estimated Bortle class here (shared by the panel and the planetarium). */
export function useBortle(place: Place) {
  return useQuery(`bortle:${place.lat},${place.lon}`, () => bortleAt(place.lat, place.lon))
}
