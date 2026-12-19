import { useEffect, type RefObject } from 'react'
import { clamp } from '../lib/math'

/** Degrees of tilt per px/ms of the pointer's speed, and the most it tilts. */
const DEGREES_PER_SPEED = 14
const MAX_TILT = 16
/** Each 60th of a second the tilt closes this share of the gap to its target… */
const FOLLOW = 0.22
/** …and the target falls back towards upright by this factor, as the drag slows. */
const SETTLE = 0.86
/** What FOLLOW and SETTLE are per, in ms; on a 120 Hz screen a frame is half of it. */
const STEP_MS = 1000 / 60
/** After a stall the tilt catches up by this many steps at most, so it doesn't jump. */
const MAX_STEPS = 3
const REDUCED_MOTION = '(prefers-reduced-motion: reduce)'

/**
 * While the range input inside `track` is dragged, marks the track
 * `dragging` (showing the date bubble, index.css) and sets --tilt on it: the
 * bubble leans back against the drag the faster it goes, then rights itself
 * when the pointer slows or lets go. Runs a frame loop only while the
 * bubble is moving, and writes the style directly, so a drag doesn't
 * re-render anything. With reduced motion the bubble shows but stays upright.
 */
export function useVelocityTilt(track: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = track.current
    const range = el?.querySelector<HTMLInputElement>('input[type="range"]')
    if (!el || !range) return
    let dragging = false
    let tilt = 0
    let target = 0
    let frame = 0
    /** When the last frame was, or null before the loop's first. */
    let drawn: number | null = null
    let last: { x: number; t: number } | null = null

    const tick = (now: number) => {
      const steps = drawn === null ? 1 : clamp((now - drawn) / STEP_MS, 0, MAX_STEPS)
      drawn = now
      tilt += (target - tilt) * (1 - (1 - FOLLOW) ** steps)
      target *= SETTLE ** steps
      el.style.setProperty('--tilt', `${tilt.toFixed(2)}deg`)
      const moving = dragging || Math.abs(tilt) > 0.05
      frame = moving ? requestAnimationFrame(tick) : 0
      if (!moving) drawn = null
    }
    const run = () => {
      if (!frame) frame = requestAnimationFrame(tick)
    }

    const onMove = (e: PointerEvent) => {
      if (!dragging) return
      const now = { x: e.clientX, t: e.timeStamp }
      if (last && now.t > last.t) {
        const speed = (now.x - last.x) / (now.t - last.t)
        target = clamp(-speed * DEGREES_PER_SPEED, -MAX_TILT, MAX_TILT)
      }
      last = now
      run()
    }
    const onUp = () => {
      dragging = false
      last = null
      target = 0
      el.classList.remove('dragging')
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      run()
    }
    const onDown = (e: PointerEvent) => {
      if (e.button !== 0) return
      dragging = true
      last = { x: e.clientX, t: e.timeStamp }
      el.classList.add('dragging')
      window.addEventListener('pointerup', onUp)
      window.addEventListener('pointercancel', onUp)
      if (!window.matchMedia(REDUCED_MOTION).matches) window.addEventListener('pointermove', onMove)
    }

    range.addEventListener('pointerdown', onDown)
    return () => {
      range.removeEventListener('pointerdown', onDown)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      cancelAnimationFrame(frame)
    }
  }, [track])
}
