import { WORLDS_RELEASED } from '../features'
import { followRandomLink } from '../explore/randomLink'
import { useBanner } from '../explore/banner'
import { storyFromHash, storyHash } from '../stories/link'
import { useStoryStore } from '../stories/store'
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

/** Opens the story a hash names, at its step; false if it names none. */
function followStoryHash(hash: string): boolean {
  const linked = storyFromHash(hash)
  if (linked === null) return false
  if (linked === 'unknown') {
    useBanner.getState().show({ title: 'The story or step this link is for doesn’t exist.' })
    return false
  }
  useStoryStore.getState().open(linked.story, linked.step, true)
  return true
}

/** The address of what is on screen. */
function currentHash(): string {
  const { story, step } = useStoryStore.getState()
  return story ? storyHash(story, step) : writeUrlState(useAppStore.getState()) + worldHash()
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
      const hash = currentHash()
      if (hash !== window.location.hash) history.replaceState(null, '', hash)
    }, 300)
  }
  const unsubscribe = useAppStore.subscribe(schedule)
  const unsubscribeWorld = useWorldStore.subscribe(schedule)
  const unsubscribeStory = useStoryStore.subscribe(schedule)

  followStoryHash(window.location.hash)
  // A shared link to a world opens it on load.
  if (worldFromHash(window.location.hash) !== null) followWorldHash(window.location.hash)

  const onHashChange = () => {
    followRandomLink()
    if (followStoryHash(window.location.hash)) return
    const s = useAppStore.getState()
    const target = targetFromHash(window.location.hash, s.view)
    const fromStory = useStoryStore.getState().story !== null
    useStoryStore.getState().drop()
    s.goTo(target)
    // The story moved the map off the app's own view.
    if (fromStory && target.view === s.view) s.flyTo(s.view)
    followWorldHash(window.location.hash)
  }
  window.addEventListener('hashchange', onHashChange)

  return () => {
    clearTimeout(timer)
    unsubscribe()
    unsubscribeWorld()
    unsubscribeStory()
    window.removeEventListener('hashchange', onHashChange)
  }
}
