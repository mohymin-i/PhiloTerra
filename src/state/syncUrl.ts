import { useAppStore } from './store'
import { targetFromHash, writeUrlState } from './url'

/**
 * Keeps the URL hash in step with the store (debounced, no history spam), and
 * follows links opened in this tab: those change only the hash, which doesn't
 * reload the page. (replaceState never fires hashchange, so this can't loop.)
 */
export function startUrlSync(): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined
  const unsubscribe = useAppStore.subscribe((s) => {
    clearTimeout(timer)
    timer = setTimeout(() => {
      const hash = writeUrlState(s)
      if (hash !== window.location.hash) history.replaceState(null, '', hash)
    }, 300)
  })

  const onHashChange = () => {
    const s = useAppStore.getState()
    s.goTo(targetFromHash(window.location.hash, s.view))
  }
  window.addEventListener('hashchange', onHashChange)

  return () => {
    clearTimeout(timer)
    unsubscribe()
    window.removeEventListener('hashchange', onHashChange)
  }
}
