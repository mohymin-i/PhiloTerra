import { useEffect, useState, type RefObject } from 'react'

const supported = typeof IntersectionObserver !== 'undefined'

/**
 * Whether `target` is visible in the scrolling `root`, or within `margin` of
 * it (an IntersectionObserver rootMargin, e.g. '50% 0px': half the root's
 * height above and below). Always true where IntersectionObserver is missing,
 * so content still shows.
 */
export function useNearView(
  target: RefObject<Element | null>,
  root: RefObject<Element | null>,
  margin: string,
): boolean {
  const [near, setNear] = useState(!supported)
  useEffect(() => {
    const el = target.current
    if (!el || !supported) return
    const observer = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), {
      root: root.current,
      rootMargin: margin,
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [target, root, margin])
  return near
}
