/**
 * Picks the events the map shows when zoomed out: the notable ones, judged
 * against what else happened around there and then. One cut-off for the whole
 * world would either leave Europe crowded or empty the places and centuries
 * with few events, where a lesser-known one is all there is.
 */

/** [id, name, date (a year, or its first and last), kind, lat, lon, sitelinks] */
export type EventRow = [number, string, number | [number, number], number, number, number, number]

/** Tile size of the overview; src/data/history.ts reads the same. */
export const OVERVIEW_TILE_DEG = 10

/** The areas within which events compete, in degrees. */
const AREA_DEG = 5
/** An event stays if fewer than this many better-known ones share its area and time… */
const MAX_BETTER_KNOWN = 20
/** …or if this many Wikipedias have an article on it. */
const ALWAYS_SITELINKS = 50

const firstOf = (row: EventRow) => (typeof row[2] === 'number' ? row[2] : row[2][0])
const lastOf = (row: EventRow) => (typeof row[2] === 'number' ? row[2] : row[2][1])

/** Years either side that count as the same time; as the slider's timeWindow (src/data/history.ts). */
function windowAround(year: number, now: number): number {
  return Math.min(500, Math.max(10, Math.abs(now - year) * 0.05))
}

export function overviewEvents(rows: EventRow[], now = new Date().getUTCFullYear()): EventRow[] {
  const areas = Map.groupBy(
    rows,
    (row) => `${Math.floor(row[4] / AREA_DEG)}_${Math.floor(row[5] / AREA_DEG)}`,
  )
  return [...areas.values()].flatMap((area) => {
    const byNotability = area.toSorted((a, b) => b[6] - a[6])
    return byNotability.filter((row, i) => {
      if (row[6] >= ALWAYS_SITELINKS) return true
      const window = windowAround((firstOf(row) + lastOf(row)) / 2, now)
      const from = firstOf(row) - window
      const to = lastOf(row) + window
      let betterKnown = 0
      for (let j = 0; j < i && betterKnown < MAX_BETTER_KNOWN; j++) {
        if (firstOf(byNotability[j]) <= to && lastOf(byNotability[j]) >= from) betterKnown++
      }
      return betterKnown < MAX_BETTER_KNOWN
    })
  })
}
