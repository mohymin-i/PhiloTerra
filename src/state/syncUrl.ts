import { WORLDS_RELEASED } from '../features'
import { followRandomLink } from '../explore/randomLink'
import { useWorldStore } from '../worlds/store'
import { worldFromHash, worldLinkHash } from '../worlds/url'
import { useAppStore } from './store'
import { targetFromHash, writeUrlState } from './url'

/**
 * The hash for what is on screen. While an invented world is open it is the
 * world's alone: the Earth place behind it can't be seen, so an address
 * copied then shouldn't give it away.
 */
export function hashNow(): string {
  const { world } = useWorldStore.getState()
  return world.status === 'open'
    ? worldLinkHash(world.params)
    : writeUrlState(useAppStore.getState())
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
      const hash = hashNow()
      if (hash !== window.location.hash) history.replaceState(null, '', hash)
    }, 300)
  }
  const unsubscribe = useAppStore.subscribe(schedule)
  const unsubscribeWorld = useWorldStore.subscribe(schedule)

  // A shared link to a world opens it on load.
  if (worldFromHash(window.location.hash) !== null) followWorldHash(window.location.hash)

  const onHashChange = () => {
    followRandomLink()
    const { hash } = window.location
    // A link to a world leaves the Earth view as it is, to come back to.
    if (!WORLDS_RELEASED || worldFromHash(hash) === null) {
      const s = useAppStore.getState()
      s.goTo(targetFromHash(hash, s.view))
    }
    followWorldHash(hash)
  }
  window.addEventListener('hashchange', onHashChange)

  return () => {
    clearTimeout(timer)
    unsubscribe()
    unsubscribeWorld()
    window.removeEventListener('hashchange', onHashChange)
  }
}
