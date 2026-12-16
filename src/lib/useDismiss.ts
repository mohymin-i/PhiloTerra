import { useEffect, useRef } from 'react'

/**
 * For a menu or popover: closes it on Escape or on a press outside the
 * element the returned ref is attached to. Escape from inside it puts the
 * focus back on its button (the element's first child button), so keyboard
 * users aren't dropped at the top of the page. `setOpen` is a state setter
 * (stable), so listeners are added once per opening.
 */
export function useDismiss<T extends HTMLElement>(open: boolean, setOpen: (open: boolean) => void) {
  const ref = useRef<T>(null)
  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      const menu = ref.current
      if (menu?.contains(document.activeElement)) {
        menu.querySelector<HTMLElement>(':scope > button')?.focus()
      }
      setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open, setOpen])
  return ref
}
