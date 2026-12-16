/**
 * The moments the timeline has rested on, for Undo and Redo (⌘Z, ⇧⌘Z). A
 * drag counts once, where it comes to rest; jumps from saved views, links
 * and Explore count like any other move.
 */

/** Moments kept to go back to. */
export const HISTORY_LIMIT = 100

export interface TimeHistory {
  /** Earlier moments, oldest first. */
  past: number[]
  present: number
  /** Moments undone, the next one to redo last. */
  future: number[]
}

export const startHistory = (year: number): TimeHistory => ({ past: [], present: year, future: [] })

/** Moves on to `year`: the moment before can be undone, and what was undone is dropped. */
export function record(h: TimeHistory, year: number): TimeHistory {
  if (year === h.present) return h
  return { past: [...h.past, h.present].slice(-HISTORY_LIMIT), present: year, future: [] }
}

/**
 * Back to the moment before. `current` is the year on screen, which may not
 * be recorded yet (a drag that hasn't come to rest): it is kept to redo.
 * Null if there is nothing to undo.
 */
export function undo(h: TimeHistory, current: number): TimeHistory | null {
  const now = record(h, current)
  const previous = now.past.at(-1)
  if (previous === undefined) return null
  return { past: now.past.slice(0, -1), present: previous, future: [...now.future, now.present] }
}

/** Forward to the moment last undone; null if there is none, or the timeline has moved since. */
export function redo(h: TimeHistory, current: number): TimeHistory | null {
  const next = h.future.at(-1)
  if (next === undefined || current !== h.present) return null
  return { past: [...h.past, h.present], present: next, future: h.future.slice(0, -1) }
}
