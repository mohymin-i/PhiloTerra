import { useLayoutEffect, type RefObject } from 'react'

/**
 * Where an element's left and top edges are on screen, leaving out its own
 * transform (an opening animation scales it): offsetLeft and offsetTop are
 * from its offset parent's padding edge, or from the viewport for a fixed
 * element or one in the top layer (a modal dialog).
 */
function untransformedCorner(el: HTMLElement): { x: number; y: number } {
  const parent = el.offsetParent
  if (!parent) return { x: el.offsetLeft, y: el.offsetTop }
  const box = parent.getBoundingClientRect()
  return {
    x: box.left + parent.clientLeft + el.offsetLeft,
    y: box.top + parent.clientTop + el.offsetTop,
  }
}

/**
 * Sets --origin-x and --origin-y on `el`: where the middle of `from` (the
 * button that opened it) is, from its top left corner. Its opening
 * animation scales about that point (index.css), so it grows out of the
 * button rather than out of nowhere.
 */
export function setOriginFrom(el: HTMLElement, from: Element) {
  const button = from.getBoundingClientRect()
  const corner = untransformedCorner(el)
  el.style.setProperty('--origin-x', `${button.left + button.width / 2 - corner.x}px`)
  el.style.setProperty('--origin-y', `${button.top + button.height / 2 - corner.y}px`)
}

/**
 * For a menu (a button and the list it opens, the two children of `menu`):
 * while it is open, its list grows out of its button.
 */
export function useMenuOrigin(menu: RefObject<HTMLElement | null>, open: boolean) {
  useLayoutEffect(() => {
    if (!open) return
    const button = menu.current?.querySelector(':scope > button')
    const list = menu.current?.querySelector<HTMLElement>(':scope > :not(button)')
    if (button && list) setOriginFrom(list, button)
  }, [menu, open])
}
