import type { Map as MlMap, PaddingOptions } from 'maplibre-gl'

type Size = { width: number; height: number }
type Padding = Required<PaddingOptions>

const NONE: Padding = { top: 0, right: 0, bottom: 0, left: 0 }
const SIDES = ['top', 'right', 'bottom', 'left'] as const
const RAD = Math.PI / 180
/** MapLibre's world is 512 px wide at zoom 0. */
const TILE = 512
/** The latitude where MapLibre stops growing the globe to match web Mercator. */
const MAX_LATITUDE = 85.051129

/** How much of the free map's shorter side the whole Earth fills when the app opens. */
export const EARTH_FILL = 0.8

/**
 * The part of the map the app's panels cover, as camera padding. MapLibre draws
 * the view's centre in the middle of the rest, and in globe projection the
 * whole Earth around it, so this is what keeps the globe in the middle of the
 * screen and puts a place flown to in the middle of what is free. `stack` is
 * the top of what stands on the bottom edge: the time slider, and the hint
 * above it until a place is picked. `panel` is the place panel, null while
 * none is open; `sheet` is how tall it may grow where it sits on the time
 * slider (upright phones), which it does while its sections load, and null
 * where it is at the side.
 */
export function coveredBy(
  map: Size,
  topBar: { bottom: number },
  stack: { top: number },
  panel: { left: number; bottom: number } | null,
  sheet: number | null,
): Padding {
  return {
    top: topBar.bottom,
    left: 0,
    right: panel && sheet === null ? map.width - panel.left : 0,
    bottom: map.height - (panel && sheet !== null ? panel.bottom - sheet : stack.top),
  }
}

/** Where the top bar's controls end: its search results, menus and notes open over the map. */
function topBarBottom(bar: Element): number {
  let bottom = bar.getBoundingClientRect().top
  for (const part of bar.querySelectorAll(':scope > :not(.search), .search-field')) {
    const { position } = getComputedStyle(part)
    if (position !== 'absolute' && position !== 'fixed') {
      bottom = Math.max(bottom, part.getBoundingClientRect().bottom)
    }
  }
  return bottom
}

/** `coveredBy` for the page as it is now. */
export function panelPadding(container: HTMLElement): Padding {
  const bar = document.querySelector('.top-bar')
  const stack = document.querySelector('.bottom-stack')
  if (!bar || !stack) return NONE
  const map = { width: container.clientWidth, height: container.clientHeight }
  const topBar = { bottom: topBarBottom(bar) }
  const panel = document.querySelector('.place-panel:not([data-closing]), .story-card')
  if (!panel) return coveredBy(map, topBar, stack.getBoundingClientRect(), null, null)
  const { position, maxHeight } = getComputedStyle(panel)
  const stackBox = stack.getBoundingClientRect()
  const panelBox = panel.getBoundingClientRect()
  // On the time slider it grows to its own limit, or to what the slider leaves of the stack's.
  const room = parseFloat(getComputedStyle(stack).maxHeight) - (stackBox.bottom - panelBox.bottom)
  const sheet = Math.min(parseFloat(maxHeight), Number.isNaN(room) ? Infinity : room)
  return coveredBy(map, topBar, stackBox, panelBox, position === 'fixed' ? null : sheet)
}

/** The shorter side of the part of the map the padding leaves free. */
export function freeSide(map: Size, padding: Padding): number {
  return Math.min(
    map.width - padding.left - padding.right,
    map.height - padding.top - padding.bottom,
  )
}

/** How far the camera is from the view's centre, in px: MapLibre's own rule. */
export const cameraDistance = (height: number, fov: number) =>
  height / 2 / Math.tan((fov * RAD) / 2)

/** How much bigger than at the equator MapLibre draws the globe, to match web Mercator's scale. */
const growth = (lat: number) => 1 / Math.cos(Math.min(Math.abs(lat), MAX_LATITUDE) * RAD)

/** The radius of the ball MapLibre draws the Earth as, in px, when the view's centre is at `lat`. */
export const ballRadius = (zoom: number, lat: number) =>
  ((TILE * 2 ** zoom) / (2 * Math.PI)) * growth(lat)

/**
 * How far from its middle the whole Earth reaches on screen, in px, seen
 * straight down. MapLibre draws the Earth as a ball of worldSize / 2π px
 * (grown with the latitude of the view's centre), seen from `cameraDistance`
 * above that centre; its outline is where the lines of sight graze the ball.
 */
export function globeRadius(zoom: number, lat: number, height: number, fov: number): number {
  const ball = ballRadius(zoom, lat)
  const camera = cameraDistance(height, fov)
  return (camera * ball) / Math.sqrt(camera * camera + 2 * camera * ball)
}

/** The zoom at which the whole Earth reaches `radius` px from its middle: `globeRadius` turned round. */
export function zoomForRadius(radius: number, lat: number, height: number, fov: number): number {
  const camera = cameraDistance(height, fov)
  const ball = (radius * radius + radius * Math.hypot(radius, camera)) / camera
  return Math.log2((ball * 2 * Math.PI) / growth(lat) / TILE)
}

/**
 * The zoom that keeps the whole Earth filling as much of the free map as it
 * did before the map changed size (a window resized, a phone turned), or null
 * to leave the zoom alone: when the Earth didn't fit before (the view was
 * nearer, and stays as near), or when nothing it fits in has changed.
 */
export function refitZoom(
  view: { zoom: number; lat: number },
  fov: number,
  before: { map: Size; padding: Padding },
  after: { map: Size; padding: Padding },
): number | null {
  const was = freeSide(before.map, before.padding)
  const now = freeSide(after.map, after.padding)
  if (was <= 0 || now <= 0 || (now === was && after.map.height === before.map.height)) return null
  const radius = globeRadius(view.zoom, view.lat, before.map.height, fov)
  if (2 * radius > was) return null
  return zoomForRadius((radius * now) / was, view.lat, after.map.height, fov)
}

/** A story frames its own steps (src/stories/StoryMap.tsx). */
const storyOpen = () => document.querySelector('.story-card') !== null

const samePadding = (a: Padding, b: Padding) =>
  SIDES.every((side) => Math.abs(a[side] - b[side]) < 0.5)

/** The map's padding, every side spelled out. */
function paddingOf(map: MlMap): Padding {
  const { top = 0, right = 0, bottom = 0, left = 0 } = map.getPadding()
  return { top, right, bottom, left }
}

/** Marks the camera moves made here, so they aren't taken for someone else's. */
const CENTRING = { centring: true }

/**
 * Keeps the Earth in the middle of the map the panels leave free: from the
 * start, as the map changes size and as the time slider grows or shrinks.
 * While a place's panel is open the map holds still, so the place just picked
 * stays where it was; `recentre` glides the Earth back to the middle once the
 * panel has closed. It starts at `view`; with `fitEarth` (no view in the
 * link) the whole Earth fills `EARTH_FILL` of the free map, on a phone as on
 * a big screen, until something else zooms the map. After that a resize keeps
 * the Earth as big as it was beside the free map, if it was all in view. Call
 * it once the map is a globe: web Mercator keeps a far-out view off the poles
 * by moving it, which would leave the Earth off its latitude and too small.
 */
export function centreInFreeArea(
  map: MlMap,
  view: { lat: number; lon: number; zoom: number },
  fitEarth: boolean,
): {
  recentre: () => void
  showWhole: () => void
  untouched: () => boolean
  stop: () => void
} {
  const container = map.getContainer()
  const fov = map.getVerticalFieldOfView()
  const measure = () => ({
    map: { width: container.clientWidth, height: container.clientHeight },
    padding: panelPadding(container),
  })
  /** The zoom that fits the whole Earth in the free map, while the view is still fitted. */
  const fit = (free: { map: Size; padding: Padding }, lat = map.getCenter().lat) => {
    const side = freeSide(free.map, free.padding)
    if (!fitting || side <= 0) return null
    return zoomForRadius((EARTH_FILL * side) / 2, lat, free.map.height, fov)
  }

  let fitting = fitEarth
  let last = measure()
  map.jumpTo(
    { center: [view.lon, view.lat], zoom: fit(last, view.lat) ?? view.zoom, padding: last.padding },
    CENTRING,
  )
  const onZoom = (e: object) => {
    if (!('centring' in e)) fitting = false
  }

  const onResize = () => {
    if (storyOpen()) return
    const before = { map: last.map, padding: paddingOf(map) }
    last = measure()
    const center = map.getCenter()
    const zoom = fit(last) ?? refitZoom({ zoom: map.getZoom(), lat: center.lat }, fov, before, last)
    if (zoom !== null) map.jumpTo({ padding: last.padding, zoom }, CENTRING)
    else if (!samePadding(last.padding, before.padding)) map.setPadding(last.padding, CENTRING)
  }
  let waiting = false
  const recentre = () => {
    if (storyOpen()) return
    // Easing now would cut a flight short, as when a story closes: the slider
    // comes back while the map flies to where it was.
    if (map.isMoving()) {
      if (waiting) return
      waiting = true
      map.once('moveend', () => {
        waiting = false
        recentre()
      })
      return
    }
    // A side panel fading out no longer counts; one in the stack does until it has
    // gone, when the stack's change of size calls this again.
    const panel = document.querySelector('.place-panel')
    if (panel && !(panel.matches('[data-closing]') && getComputedStyle(panel).position === 'fixed'))
      return
    const now = measure()
    const zoom = fit(now)
    if (zoom !== null && Math.abs(zoom - map.getZoom()) > 0.001) {
      map.easeTo({ padding: now.padding, zoom, duration: 300 }, CENTRING)
    } else if (!samePadding(now.padding, paddingOf(map))) {
      map.easeTo({ padding: now.padding, duration: 300 }, CENTRING)
    }
  }
  map.on('zoomstart', onZoom)
  map.on('resize', onResize)
  const observer = new ResizeObserver(recentre)
  const stack = document.querySelector('.bottom-stack')
  if (stack) observer.observe(stack)
  return {
    recentre,
    /** Back to the view it started from with the whole Earth fitted, as when the app opens. */
    showWhole: () => {
      fitting = true
      last = measure()
      const zoom = fit(last, view.lat) ?? view.zoom
      map.easeTo(
        { center: [view.lon, view.lat], zoom, padding: last.padding, duration: 1200 },
        CENTRING,
      )
    },
    /** Whether the map still shows `view`, only fitted to the screen. */
    untouched: () => {
      const { lat, lng } = map.getCenter()
      return fitting && Math.abs(lat - view.lat) < 1e-6 && Math.abs(lng - view.lon) < 1e-6
    },
    stop: () => {
      map.off('zoomstart', onZoom)
      map.off('resize', onResize)
      observer.disconnect()
    },
  }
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
