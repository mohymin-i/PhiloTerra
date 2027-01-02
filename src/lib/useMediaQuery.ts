import { useCallback, useSyncExternalStore } from 'react'

/** The phone layouts of index.css: narrow or upright, or held sideways. */
export const PHONE = '(max-width: 700px), (max-height: 500px) and (orientation: landscape)'

/** Whether a media query matches, kept up to date (false where there are none, as in tests). */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (changed: () => void) => {
      const media = globalThis.matchMedia?.(query)
      media?.addEventListener('change', changed)
      return () => media?.removeEventListener('change', changed)
    },
    [query],
  )
  return useSyncExternalStore(subscribe, () => globalThis.matchMedia?.(query).matches ?? false)
}
