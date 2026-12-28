import { borderAt, loadBorders, periodFor } from '../../data/borders'
import { coordKey } from '../../lib/geo'
import { useQuery } from '../../lib/useQuery'
import { articleByTitle, type TitledArticle } from '../../lib/wiki'
import type { Place } from '../../state/store'

export interface PolityArticle {
  /** The polity as the borders name it. */
  name: string
  /** Its article's title in the border data: "id:…" for one only in another language's Wikipedia. */
  wiki: string | null
  /** Its English Wikipedia article, or null if there is none. */
  article: TitledArticle | null
}

/**
 * The Wikipedia article on the state, empire or people whose land a place was
 * in during `year` (data null: outside any mapped state), from the historical
 * borders, whether or not their layer is on. Asks nothing for a year without
 * border maps.
 */
export function usePolityArticle(place: Place, year: number) {
  const period = periodFor(year)
  const key = period === null ? null : `polity-article:${period}:${coordKey(place, 3)}`
  return useQuery(key, async (): Promise<PolityArticle | null> => {
    const polity = borderAt(await loadBorders(period!), place.lat, place.lon)?.properties
    if (!polity) return null
    const { NAME: name, WIKI: wiki } = polity
    return { name, wiki, article: wiki ? await articleByTitle(wiki) : null }
  })
}
