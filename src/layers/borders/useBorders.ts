import { BORDERS_END, BORDERS_START, loadBorders, periodFor } from '../../data/borders'
import { useQuery } from '../../lib/useQuery'
import { formatCalendarYear, HISTORICAL_MIN_YEAR } from '../../time/time'

/** Whether a year is in history, before the base map's borders, today's, take over. */
export const inBorderTime = (year: number) => year >= HISTORICAL_MIN_YEAR && year < BORDERS_END

/** Said in place of borders for a year before the first map. */
export const BEFORE_BORDERS = `Border maps begin in ${formatCalendarYear(BORDERS_START)}, when the first states were forming.`

/** The borders of the period a year falls in (shared by the map layer and the panel). */
export function useBorders(year: number) {
  const period = periodFor(year)
  const query = useQuery(period === null ? null : `borders:${period}`, () => loadBorders(period!))
  return { period, ...query }
}
