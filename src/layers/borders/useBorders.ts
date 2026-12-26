import { BORDERS_START, loadBorders, periodFor } from '../../data/borders'
import { useQuery } from '../../lib/useQuery'
import { formatCalendarYear } from '../../time/time'

/** Said in place of borders for a year before the first map. */
export const BEFORE_BORDERS = `Border maps begin in ${formatCalendarYear(BORDERS_START)}, when the first states were forming.`

/** The borders of the period a year falls in (shared by the map layer and the panel). */
export function useBorders(year: number) {
  const period = periodFor(year)
  const query = useQuery(period === null ? null : `borders:${period}`, () => loadBorders(period!))
  return { period, ...query }
}
