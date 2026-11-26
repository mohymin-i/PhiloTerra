import { countryFacts } from '../../data/culture'
import { reverseGeocodeDetails } from '../../lib/geocode'
import { useQuery } from '../../lib/useQuery'
import { natureArticles } from '../../lib/wiki'
import type { Place } from '../../state/store'

/**
 * Wikipedia articles on the geology, flora and fauna of the areas a place
 * lies in. Reuses the cached reverse-geocoding request, plus one Wikipedia query.
 */
export function useNatureLinks(place: Place) {
  const key = `nature:${place.lat.toFixed(3)},${place.lon.toFixed(3)}`
  return useQuery(key, async () => {
    const geo = await reverseGeocodeDetails(place.lat, place.lon)
    if (!geo.countryCode) return [] // at sea, or not inside a country
    // Wikidata's English country name often matches Wikipedia's titles where
    // the geocoder's doesn't ("Czech Republic", not "Czechia").
    const facts = await countryFacts(geo.countryCode).catch(() => null)
    return natureArticles([geo.city, geo.state, geo.country, facts?.name])
  })
}
