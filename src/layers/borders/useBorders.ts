import { loadBorders, periodFor } from '../../data/borders'
import { useQuery } from '../../lib/useQuery'

/** The borders of the period a year falls in (shared by the map layer and the panel). */
export function useBorders(year: number) {
  const period = periodFor(year)
  const query = useQuery(period === null ? null : `borders:${period}`, () => loadBorders(period!))
  return { period, ...query }
}
