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
