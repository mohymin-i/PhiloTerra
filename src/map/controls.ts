import {
  GlobeControl,
  NavigationControl,
  type ControlPosition,
  type Map as MlMap,
} from 'maplibre-gl'

/** The app's phone layouts (the same media queries as in index.css). */
const SIDEWAYS = '(max-height: 500px) and (orientation: landscape)'
const NARROW = '(max-width: 700px)'

/**
 * The corner the panels leave free: the bottom right on big screens, the top
 * right on upright phones (panels along the bottom), and the top left on
 * phones held sideways (place panel on the right, time slider at the bottom).
 */
function freeCorner(): ControlPosition {
  if (window.matchMedia(SIDEWAYS).matches) return 'top-left'
  return window.matchMedia(NARROW).matches ? 'top-right' : 'bottom-right'
}

/**
 * Adds the globe, zoom and compass buttons, and moves them when the screen
 * turns. Returns a function that stops following it.
 */
export function addControls(map: MlMap): () => void {
  const controls = [
    new GlobeControl(),
    new NavigationControl({ showZoom: !window.matchMedia('(pointer: coarse)').matches }),
  ]
  let corner = freeCorner()
  for (const control of controls) map.addControl(control, corner)

  const move = () => {
    if (freeCorner() === corner) return
    corner = freeCorner()
    for (const control of controls) map.removeControl(control)
    for (const control of controls) map.addControl(control, corner)
  }
  const queries = [SIDEWAYS, NARROW].map((query) => window.matchMedia(query))
  for (const query of queries) query.addEventListener('change', move)
  return () => {
    for (const query of queries) query.removeEventListener('change', move)
  }
}
