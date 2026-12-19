import { useLayoutEffect, useRef } from 'react'

/** The chosen option in a segmented control or a row of tabs. */
const CHOSEN = ':scope > [aria-pressed="true"], :scope > [aria-selected="true"]'

/**
 * For a segmented control or a row of tabs: keeps an indicator (the
 * element's ::before or ::after in index.css) over the chosen option, so it
 * glides from one option to the next instead of jumping. Sets --glide-x,
 * --glide-y, --glide-w and --glide-h on the element, and data-glide once
 * placed: "placed" the first time (so the indicator doesn't fly in from the
 * corner), "moving" after that (when the CSS animates it). When options
 * change size (a label with the year in it) it keeps to the chosen one
 * without animating, so it never trails behind its label.
 */
export function useGlide<T extends HTMLElement>(chosen: unknown) {
  const ref = useRef<T>(null)

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    let frame = 0
    const place = (glide: boolean) => {
      const on = el.querySelector<HTMLElement>(CHOSEN)
      if (!on) {
        delete el.dataset.glide
        return
      }
      const box = {
        '--glide-x': `${on.offsetLeft}px`,
        '--glide-y': `${on.offsetTop}px`,
        '--glide-w': `${on.offsetWidth}px`,
        '--glide-h': `${on.offsetHeight}px`,
      }
      // Already there, or on its way there: an observer's first report mustn't cut a glide short.
      const there = Object.entries(box).every(([k, v]) => el.style.getPropertyValue(k) === v)
      if (there && el.dataset.glide) return
      if (!glide || !el.dataset.glide) {
        el.dataset.glide = 'placed'
        // From the next frame on, changes animate.
        cancelAnimationFrame(frame)
        frame = requestAnimationFrame(() => {
          if (el.dataset.glide) el.dataset.glide = 'moving'
        })
      }
      for (const [k, v] of Object.entries(box)) el.style.setProperty(k, v)
    }
    place(true)
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => place(false))
    observer.observe(el)
    for (const option of el.children) observer.observe(option)
    return () => observer.disconnect()
  }, [chosen])

  return ref
}
