import { useAppStore } from './store'
import { writeUrlState } from './url'

/** Keeps the URL hash in step with the store (debounced, no history spam). */
export function startUrlSync(): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined
  return useAppStore.subscribe((s) => {
    clearTimeout(timer)
    timer = setTimeout(() => {
      const hash = writeUrlState(s)
      if (hash !== window.location.hash) history.replaceState(null, '', hash)
    }, 300)
  })
}
