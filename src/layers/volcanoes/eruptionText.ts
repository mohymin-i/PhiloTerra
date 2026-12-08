import { eruptionState, type Eruption, type Volcano } from '../../data/earth'
import { formatCalendarYear } from '../../time/time'

/** "1883", or "c. 1610 BCE" for an eruption dated only roughly. */
function when(e: Eruption, year: number): string {
  return `${e.approximate && year === e.start ? 'c. ' : ''}${formatCalendarYear(year)}`
}

/**
 * A volcano's eruptions as they stood in the year shown: "erupting in 1883",
 * "erupting since 1913", "last erupted 1631". In the present year, its last
 * known eruption.
 */
export function eruptionText(v: Volcano, year: number, present: boolean): string {
  if (present) {
    return v.lastEruption === null
      ? 'last eruption unknown'
      : `last known eruption ${formatCalendarYear(v.lastEruption)}`
  }
  const state = eruptionState(v, year)
  if (state && 'erupting' in state) {
    const e = state.erupting
    return e.start === Math.floor(year)
      ? `erupting in ${when(e, e.start)}`
      : `erupting since ${when(e, e.start)}`
  }
  if (state) return `last erupted ${when(state.last, state.last.end)}`
  // Some volcanoes have a last eruption year but no dated eruptions.
  if (v.eruptions.length === 0 && v.lastEruption !== null && v.lastEruption <= year)
    return `last erupted ${formatCalendarYear(v.lastEruption)}`
  return v.eruptions.length > 0 || v.lastEruption !== null
    ? 'no dated eruption before then'
    : 'eruptions unknown'
}
