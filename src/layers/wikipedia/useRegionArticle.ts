import { coordKey } from '../../lib/geo'
import { reverseGeocodeDetails } from '../../lib/geocode'
import { useQuery } from '../../lib/useQuery'
import { regionArticle } from '../../lib/wiki'
import type { Place } from '../../state/store'

/**
 * The Wikipedia article on the state or province a place lies in (or its
 * country, where there is none). Reuses the cached reverse-geocoding request.
 */
export function useRegionArticle(place: Place) {
  const key = `region-article:${coordKey(place, 3)}`
  return useQuery(key, async () => {
    const geo = await reverseGeocodeDetails(place.lat, place.lon)
    if (!geo.countryCode) return null // at sea, or not inside a country
    return regionArticle(geo.state, geo.countryCode)
  })
}
