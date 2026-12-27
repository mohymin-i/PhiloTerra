import { WORLDS_RELEASED } from '../features'
import { followRandomLink } from '../explore/randomLink'
import { useWorldStore } from '../worlds/store'
import { encodeWorld, worldFromHash } from '../worlds/url'
import { useAppStore } from './store'
import { targetFromHash, writeUrlState } from './url'

/** The open invented world's part of the hash (src/worlds/url.ts), if one is open. */
function worldHash(): string {
  const { world } = useWorldStore.getState()
  return world.status === 'open' ? `&w=${encodeWorld(world.params)}` : ''
}

/** Opens the world a hash names, refuses a broken one, or closes any world if it names none. */
function followWorldHash(hash: string) {
  if (!WORLDS_RELEASED) return
  const linked = worldFromHash(hash)
  const store = useWorldStore.getState()
  if (linked === null) store.close()
  else if ('params' in linked) store.open(linked.params)
  else store.showInvalid(linked.error)
}

/**
 * Keeps the URL hash in step with the store (debounced, no history spam), and
 * follows links opened in this tab: those change only the hash, which doesn't
 * reload the page. (replaceState never fires hashchange, so this can't loop.)
 */
export function startUrlSync(): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined
  const schedule = () => {
    clearTimeout(timer)
    timer = setTimeout(() => {
      const hash = writeUrlState(useAppStore.getState()) + worldHash()
      if (hash !== window.location.hash) history.replaceState(null, '', hash)
    }, 300)
  }
  const unsubscribe = useAppStore.subscribe(schedule)
  const unsubscribeWorld = useWorldStore.subscribe(schedule)

  // A shared link to a world opens it on load.
  if (worldFromHash(window.location.hash) !== null) followWorldHash(window.location.hash)

  const onHashChange = () => {
    followRandomLink()
    const s = useAppStore.getState()
    s.goTo(targetFromHash(window.location.hash, s.view))
    followWorldHash(window.location.hash)
  }
  window.addEventListener('hashchange', onHashChange)

  return () => {
    clearTimeout(timer)
    unsubscribe()
    unsubscribeWorld()
    window.removeEventListener('hashchange', onHashChange)
  }
}
