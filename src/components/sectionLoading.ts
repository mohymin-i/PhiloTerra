import { createContext, useContext, useLayoutEffect } from 'react'

/**
 * Lets a place-panel section know while something inside it is loading:
 * call it when loading starts, and the function it returns when done. The
 * section keeps its last height meanwhile, so a one-line "Loading…" doesn't
 * pull the sections below into view (and make them load too).
 */
export const SectionLoading = createContext<(() => () => void) | null>(null)

/** Reports `loading` to the enclosing section, if any (before paint, so its height holds). */
export function useReportLoading(loading: boolean): void {
  const report = useContext(SectionLoading)
  useLayoutEffect(() => (loading && report ? report() : undefined), [loading, report])
}
