import { useCallback, useSyncExternalStore } from 'react'

/** The phone layouts of index.css: narrow or upright, or held sideways. */
export const PHONE = '(max-width: 700px), (max-height: 500px) and (orientation: landscape)'

/** Whether a media query holds, kept up to date as the window changes or the phone turns. */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (changed: () => void) => {
      const list = window.matchMedia(query)
      list.addEventListener('change', changed)
      return () => list.removeEventListener('change', changed)
    },
    [query],
  )
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches)
}
