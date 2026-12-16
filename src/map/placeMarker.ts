import { Marker } from 'maplibre-gl'

/**
 * The selected place's marker: a round dot centred on the point, in the
 * theme's marker colour (a red pin, like Wikipedia's location maps), which
 * drops into place and sends out a slow ripple (styled by .place-marker in
 * index.css). `scale` shrinks it, e.g. for an ancient position.
 */
export function placeMarker(scale = 1): Marker {
  const element = document.createElement('div')
  element.className = 'place-marker'
  element.style.setProperty('--scale', String(scale))
  return new Marker({ element, anchor: 'center' })
}
