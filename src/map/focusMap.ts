/**
 * Puts the keyboard focus on the map: where it goes when the panel that held
 * it closes, so keyboard users carry on from the globe, not from the top of
 * the page.
 */
export function focusMap() {
  document
    .querySelector<HTMLElement>('.map-canvas .maplibregl-canvas')
    ?.focus({ preventScroll: true })
}
