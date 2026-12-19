import { useLayoutEffect, useRef, useState } from 'react'

/**
 * Keeps something on the page while it animates out. Render it while
 * `present`, put `ref` on it, and pass `closing` to its data-closing (and
 * inert) attribute, which index.css gives a closing animation. It goes once
 * the animations running on the element itself have ended, or at once if
 * there are none, so there is no duration here to keep in step with the CSS.
 * Opened again on its way out, it stays.
 */
export function usePresence<T extends HTMLElement>(open: boolean) {
  const ref = useRef<T>(null)
  const [present, setPresent] = useState(open)
  if (open && !present) setPresent(true)
  const closing = present && !open

  useLayoutEffect(() => {
    if (!closing) return
    // (jsdom has no getAnimations.)
    const running = ref.current?.getAnimations?.() ?? []
    if (running.length === 0) {
      setPresent(false)
      return
    }
    let cancelled = false
    // Settled, not resolved: an animation cancelled part-way has ended too.
    void Promise.allSettled(running.map((a) => a.finished)).then(() => {
      if (!cancelled) setPresent(false)
    })
    return () => {
      cancelled = true
    }
  }, [closing])

  return { ref, present: present || open, closing }
}
