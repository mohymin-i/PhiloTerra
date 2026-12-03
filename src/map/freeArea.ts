import type { PaddingOptions } from 'maplibre-gl'

const NONE = { top: 0, right: 0, bottom: 0, left: 0 }

/**
 * The part of the map the app's panels cover while a place is open, as camera
 * padding, so that a place flown to lands in the middle of the rest. `sheet` is
 * how tall the place panel may grow where it sits on the time slider (upright
 * phones), which it does while its sections load; null where it is at the side.
 */
export function coveredBy(
  map: { width: number; height: number },
  topBar: { bottom: number },
  slider: { top: number },
  panel: { left: number; bottom: number },
  sheet: number | null,
): Required<PaddingOptions> {
  return {
    top: topBar.bottom,
    left: 0,
    right: sheet === null ? map.width - panel.left : 0,
    bottom: map.height - (sheet === null ? slider.top : panel.bottom - sheet),
  }
}

/** `coveredBy` for the page as it is now; nothing while no place is open. */
export function panelPadding(container: HTMLElement): Required<PaddingOptions> {
  const box = (selector: string) => document.querySelector(selector)?.getBoundingClientRect()
  const panel = document.querySelector('.place-panel')
  const topBar = box('.top-bar')
  const slider = box('.time-slider')
  if (!panel || !topBar || !slider) return NONE
  const { position, maxHeight } = getComputedStyle(panel)
  return coveredBy(
    { width: container.clientWidth, height: container.clientHeight },
    topBar,
    slider,
    panel.getBoundingClientRect(),
    position === 'fixed' ? null : parseFloat(maxHeight),
  )
}

/**
 * How far to pan the map, in pixels, so the point at `p` lies in the part
 * the panels leave free, at least `margin` from its edges; [0, 0] if it
 * already does. Used after a click, since the place panel then opens over
 * part of the map and could cover the place just picked.
 */
export function revealOffset(
  p: { x: number; y: number },
  map: { width: number; height: number },
  covered: Required<PaddingOptions>,
  margin = 48,
): [number, number] {
  const shift = (at: number, low: number, high: number) =>
    high < low ? 0 : at < low ? at - low : at > high ? at - high : 0
  return [
    shift(p.x, covered.left + margin, map.width - covered.right - margin),
    shift(p.y, covered.top + margin, map.height - covered.bottom - margin),
  ]
}
