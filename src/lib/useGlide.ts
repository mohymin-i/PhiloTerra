import { useLayoutEffect, useRef } from 'react'

/** The chosen option in a segmented control or a row of tabs. */
const CHOSEN = ':scope > [aria-pressed="true"], :scope > [aria-selected="true"]'

/**
 * For a segmented control or a row of tabs: keeps an indicator (the
 * element's ::before or ::after in index.css) over the chosen option, so it
 * glides from one option to the next instead of jumping. Sets --glide-x,
 * --glide-y, --glide-w and --glide-h on the element, and data-glide once
 * placed: "placed" the first time (so the indicator doesn't fly in from the
 * corner), "moving" after that (when the CSS animates it). Options that
 * change size (a label with the year in it) move it too.
 */
export function useGlide<T extends HTMLElement>(chosen: unknown) {
  const ref = useRef<T>(null)

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const place = () => {
      const on = el.querySelector<HTMLElement>(CHOSEN)
      if (!on) {
        delete el.dataset.glide
        return
      }
      el.style.setProperty('--glide-x', `${on.offsetLeft}px`)
      el.style.setProperty('--glide-y', `${on.offsetTop}px`)
      el.style.setProperty('--glide-w', `${on.offsetWidth}px`)
      el.style.setProperty('--glide-h', `${on.offsetHeight}px`)
      if (!el.dataset.glide) {
        el.dataset.glide = 'placed'
        // From the next frame on, changes animate.
        requestAnimationFrame(() => {
          if (el.dataset.glide) el.dataset.glide = 'moving'
        })
      }
    }
    place()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(place)
    observer.observe(el)
    for (const option of el.children) observer.observe(option)
    return () => observer.disconnect()
  }, [chosen])

  return ref
}
