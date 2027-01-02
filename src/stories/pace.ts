import type { StoryStep } from './types'

/** An easy reading speed, as the eye also has the map to follow. */
const WORDS_PER_MINUTE = 200
/** Time for the flight, and to look at the map. */
const LOOK_MS = 4000
const LEAST_MS = 9000

/** How long Play stays on a step: as long as its text takes to read. */
export function stepMs(step: StoryStep, phone: boolean): number {
  const words = (phone ? step.short : step.long.join(' ')).split(/\s+/).length
  return Math.max(LEAST_MS, LOOK_MS + (words / WORDS_PER_MINUTE) * 60_000)
}
