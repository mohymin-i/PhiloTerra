import type { LngLat, Map as MlMap } from 'maplibre-gl'

/**
 * Picking a place without a pointer. MapLibre's keys already move the map
 * (arrows) and zoom it (+ and −); while it has the keyboard focus, a sight
 * marks the middle of the free map, and Enter picks the place under it.
 * Returns a function that takes it all away again.
 */
export function addKeyboardPick(map: MlMap, pick: (at: LngLat) => void): () => void {
  const canvas = map.getCanvas()
  const sight = document.createElement('div')
  sight.className = 'map-sight'
  sight.setAttribute('aria-hidden', 'true')
  const hint = document.createElement('span')
  hint.className = 'small'
  hint.textContent = 'Enter picks this place'
  sight.append(hint)
  sight.hidden = true

  const help = document.createElement('p')
  help.id = 'map-help'
  help.className = 'sr-only'
  help.textContent =
    'Arrow keys move the map, plus and minus zoom, and Enter picks the place in the middle.'
  map.getContainer().append(sight, help)
  canvas.setAttribute('aria-describedby', help.id)

  const place = () => {
    if (sight.hidden) return
    const { x, y } = map.project(map.getCenter())
    sight.style.translate = `${x}px ${y}px`
  }
  const onFocus = () => {
    // Only for the keyboard: a press on the map focuses it too.
    sight.hidden = !canvas.matches(':focus-visible')
    place()
  }
  const hide = () => {
    sight.hidden = true
  }
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Enter' || e.repeat) return
    e.preventDefault()
    pick(map.getCenter())
  }
  canvas.addEventListener('focus', onFocus)
  canvas.addEventListener('blur', hide)
  canvas.addEventListener('pointerdown', hide)
  canvas.addEventListener('keydown', onKeyDown)
  map.on('move', place)
  map.on('resize', place)
  return () => {
    canvas.removeEventListener('focus', onFocus)
    canvas.removeEventListener('blur', hide)
    canvas.removeEventListener('pointerdown', hide)
    canvas.removeEventListener('keydown', onKeyDown)
    map.off('move', place)
    map.off('resize', place)
    sight.remove()
    help.remove()
  }
}
