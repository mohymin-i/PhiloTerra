import { clamp } from './math'

/** The buttons that lean towards the mouse: the main thing to do in each place. */
const MAGNETIC = 'button.primary:not(:disabled)'
/** How far a button leans at most, in px, when the mouse is at its edge. */
const PULL = 5

/**
 * Primary buttons lean towards the mouse over them, by a few px, as if drawn
 * to it, and spring back when it leaves (index.css). Only for a mouse or
 * trackpad, and not for whoever asks for less motion. One listener for the
 * page, so a button needs nothing of its own; it reads one button's box a
 * frame, and only while the mouse is over one.
 */
export function startMagnets() {
  const still = window.matchMedia('(prefers-reduced-motion: reduce)')
  let pulled: HTMLElement | null = null
  let last: PointerEvent | null = null
  let frame = 0

  const release = () => {
    if (!pulled) return
    pulled.style.removeProperty('--pull-x')
    pulled.style.removeProperty('--pull-y')
    delete pulled.dataset.pulled
    pulled = null
  }
  const update = () => {
    frame = 0
    const e = last
    const target = e?.target instanceof Element ? e.target.closest<HTMLElement>(MAGNETIC) : null
    if (!e || !target || still.matches) return release()
    if (target !== pulled) release()
    pulled = target
    // Its box without the lean, so the pull doesn't feed on itself.
    const box = target.getBoundingClientRect()
    // (The lean it has now, part-way through its transition, not the one it is headed for.)
    const [x = 0, y = 0] = getComputedStyle(target)
      .translate.split(' ')
      .map((v) => parseFloat(v) || 0)
    const across = (e.clientX - (box.left - x + box.width / 2)) / (box.width / 2)
    const down = (e.clientY - (box.top - y + box.height / 2)) / (box.height / 2)
    target.dataset.pulled = ''
    target.style.setProperty('--pull-x', `${(clamp(across, -1, 1) * PULL).toFixed(1)}px`)
    target.style.setProperty('--pull-y', `${(clamp(down, -1, 1) * PULL * 0.6).toFixed(1)}px`)
  }

  document.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType !== 'mouse') return
      last = e
      if (!frame) frame = requestAnimationFrame(update)
    },
    { passive: true },
  )
  // Out of the window altogether: nothing to follow.
  document.documentElement.addEventListener('pointerleave', () => {
    last = null
    cancelAnimationFrame(frame)
    frame = 0
    release()
  })
}
