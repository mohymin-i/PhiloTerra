import { useEffect, useMemo, useRef, useState } from 'react'
import type { GeoJSONSource, LayerSpecification, Map as MlMap, Popup } from 'maplibre-gl'
import type { Feature, FeatureCollection } from 'geojson'
import { MapLayerStatus } from '../components/ui'
import { loadRegions, loadStoryLand } from '../data/stories'
import { useBorders } from '../layers/borders/useBorders'
import { clamp } from '../lib/math'
import { labelPoint, partArea, polygonParts } from '../lib/polygons'
import { useQuery } from '../lib/useQuery'
import { articleUrl } from '../lib/wiki'
import { hideBaseLayers } from '../map/baseLayers'
import { flightMs } from '../map/flight'
import { panelPadding } from '../map/freeArea'
import { useAreaSlot } from '../map/useAreaSlot'
import {
  BOLD_LABEL_FONT,
  EMPTY,
  INTERACTIVE_PREFIX,
  LABEL_FONT,
  pointFeatures,
  useGeoJsonLayer,
} from '../map/useGeoJsonLayer'
import { usePopupOnClick } from '../map/usePopupOnClick'
import { viewForBounds } from './camera'
import { PLACE_COLORS } from './placeColors'
import { useStoryStore } from './store'
import { dotOf, staysOn, type RegionSet, type Stop, type Story } from './types'

const AREA_LAYERS = ['story-lit', 'story-lit-hatch', 'story-lit-edge']
const HATCH = 'story-hatch'
const ARROW = 'story-arrow'
const PLACES_HIT = `${INTERACTIVE_PREFIX}story-places`
const GOLD = '#f2b705'
/** How long the army's line takes to reach the step's last stop. */
const MARCH_MS = 2200

/** Today's towns, roads and the like, whose names would crowd out the story's. */
const MODERN = new Set([
  'place',
  'transportation',
  'transportation_name',
  'building',
  'poi',
  'landuse',
  'aeroway',
  'aerodrome_label',
])
const isModern = (layer: LayerSpecification) =>
  'source-layer' in layer && MODERN.has(layer['source-layer'] ?? '')

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** The story's part of the map: its camera, the land won, the army's way and the places named. */
export function StoryMap({ map, story, step }: { map: MlMap; story: Story; step: number }) {
  useLockedCamera(map)
  useEffect(() => hideBaseLayers(map, isModern), [map])
  useFraming(map, story, step)
  useRoute(map, story, step)
  usePlaces(map, story, step)
  return (
    <>
      {story.follows && <LandWon map={map} story={story} step={step} />}
      {story.regions && <Regions map={map} story={story} step={step} set={story.regions} />}
      {story.steps.some((s) => s.countries) && <Countries map={map} story={story} step={step} />}
    </>
  )
}

function LandWon({ map, story, step }: { map: MlMap; story: Story; step: number }) {
  const land = useQuery(`story-land:${story.id}`, () => loadStoryLand(story.id))
  const gained = land.data?.gained[step] ?? null
  useLit(
    map,
    useMemo(() => (gained ? [gained] : []), [gained]),
  )
  return <MapLayerStatus query={land} what="the land won" />
}

interface RegionsProps {
  map: MlMap
  story: Story
  step: number
  set: RegionSet
}

/** The regions' outlines, the names of the US states, and the regions the step marks. */
function Regions({ map, story, step, set }: RegionsProps) {
  const query = useQuery(`story-regions:${set}`, () => loadRegions(set))
  const regions = query.data
  const names = story.steps[step].marks?.names
  useLit(
    map,
    useMemo(
      () => regions?.features.filter((f) => names?.includes(f.properties.name)) ?? [],
      [regions, names],
    ),
  )
  const labels = useMemo(
    () =>
      pointFeatures(
        ((set === 'us-states' && regions?.features) || []).map((f) => {
          const parts = polygonParts(f.geometry)
          const [lon, lat] = labelPoint(parts.reduce((a, b) => (partArea(b) > partArea(a) ? b : a)))
          return { lat, lon, name: f.properties.name }
        }),
        ({ name }) => ({ name }),
      ),
    [set, regions],
  )
  useGeoJsonLayer(map, 'story-regions', regions ?? EMPTY, [
    {
      id: 'story-regions',
      type: 'line',
      paint: { 'line-color': '#6b5a48', 'line-width': 1, 'line-opacity': 0.6 },
    },
  ])
  useGeoJsonLayer(map, 'story-region-names', labels, [
    {
      id: 'story-region-names',
      type: 'symbol',
      layout: {
        'text-field': ['get', 'name'],
        'text-font': LABEL_FONT,
        'text-size': 12,
        'text-max-width': 7,
      },
      paint: { 'text-color': '#4f4336', 'text-halo-color': '#fff8e6', 'text-halo-width': 1.5 },
    },
  ])
  return <MapLayerStatus query={query} what="the regions" />
}

/** The countries the step marks, as the borders of its moment have them. */
function Countries({ map, story, step }: { map: MlMap; story: Story; step: number }) {
  const { when, countries } = story.steps[step]
  const areas = useBorders(when).data?.areas
  const names = countries?.names
  // (The borders' own layer says when they can't be loaded.)
  useLit(
    map,
    useMemo(
      () => areas?.features.filter((f) => names?.includes(f.properties.NAME)) ?? [],
      [areas, names],
    ),
  )
  return null
}

/** Only the story moves the map: none of the gestures or keys do, until it closes. */
function useLockedCamera(map: MlMap) {
  useEffect(() => {
    const ways = [
      map.scrollZoom,
      map.boxZoom,
      map.dragRotate,
      map.dragPan,
      map.keyboard,
      map.doubleClickZoom,
      map.touchZoomRotate,
      map.touchPitch,
    ].filter((way) => way.isEnabled())
    for (const way of ways) way.disable()
    // Its keys do nothing now, so Tab passes it by.
    const canvas = map.getCanvas()
    const { tabIndex } = canvas
    canvas.tabIndex = -1
    return () => {
      canvas.tabIndex = tabIndex
      for (const way of ways) way.enable()
    }
  }, [map])
}

/** Flies to each step's bounds, and keeps them framed as the window or the card changes size. */
function useFraming(map: MlMap, story: Story, step: number) {
  useEffect(() => {
    const { bounds } = story.steps[step]
    const frame = () => {
      const padding = panelPadding(map.getContainer())
      const { clientWidth, clientHeight } = map.getContainer()
      const free = {
        width: clientWidth - padding.left - padding.right,
        height: clientHeight - padding.top - padding.bottom,
      }
      return {
        padding,
        view: viewForBounds(bounds, free, clientHeight, map.getVerticalFieldOfView()),
      }
    }
    const { padding, view } = frame()
    const c = map.getCenter()
    const { clientWidth, clientHeight } = map.getContainer()
    map.flyTo({
      center: [view.lon, view.lat],
      zoom: view.zoom,
      bearing: 0,
      pitch: 0,
      padding,
      duration: flightMs(
        { lat: c.lat, lon: c.lng, zoom: map.getZoom() },
        view,
        Math.max(clientWidth, clientHeight),
      ),
    })
    const refit = () => {
      const { padding, view } = frame()
      map.jumpTo({ center: [view.lon, view.lat], zoom: view.zoom, padding })
    }
    map.on('resize', refit)
    return () => {
      map.off('resize', refit)
    }
  }, [map, story, step])
}

/** Slanted gold stripes, as plain gold could be taken for the tint of a polity. */
function hatch() {
  const [size, stripe] = [16, 4]
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(GOLD.slice(i, i + 2), 16))
  const data = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++)
      if ((x + y) % size < stripe) data.set([r, g, b, 255], (y * size + x) * 4)
  return { width: size, height: size, data }
}

/** Land the step marks lights up, then settles to a lasting tint. */
function useLit(map: MlMap, land: Feature[]) {
  const data = useMemo<FeatureCollection>(
    () => ({ type: 'FeatureCollection', features: land }),
    [land],
  )
  const slot = useAreaSlot(map, AREA_LAYERS)
  // Before the layer that draws with it is added.
  useEffect(() => {
    if (!map.hasImage(HATCH)) map.addImage(HATCH, hatch(), { pixelRatio: 2 })
  }, [map])
  useGeoJsonLayer(
    map,
    'story-lit',
    data,
    [
      {
        id: 'story-lit',
        type: 'fill',
        paint: { 'fill-color': GOLD, 'fill-opacity': 0.3, 'fill-antialias': false },
      },
      {
        id: 'story-lit-hatch',
        type: 'fill',
        paint: { 'fill-pattern': HATCH, 'fill-opacity': 0.7 },
      },
      {
        id: 'story-lit-edge',
        type: 'line',
        layout: { 'line-join': 'round' },
        paint: { 'line-color': GOLD, 'line-width': 2, 'line-opacity': 0.8 },
      },
    ],
    slot,
  )
  useEffect(() => {
    for (const id of AREA_LAYERS) if (map.getLayer(id)) map.moveLayer(id, slot)
  }, [map, slot])
  useEffect(() => {
    if (!land.length || reducedMotion()) return
    map.setPaintProperty('story-lit', 'fill-opacity-transition', { duration: 0 })
    map.setPaintProperty('story-lit', 'fill-opacity', 0.75)
    // Once the camera has mostly arrived.
    const settle = setTimeout(() => {
      map.setPaintProperty('story-lit', 'fill-opacity-transition', { duration: 1800 })
      map.setPaintProperty('story-lit', 'fill-opacity', 0.3)
    }, 1400)
    return () => clearTimeout(settle)
  }, [map, land])
}

type Way = readonly Stop[]

const lines = (ways: readonly Way[]): FeatureCollection => ({
  type: 'FeatureCollection',
  features: ways
    .filter((stops) => stops.length > 1)
    .map((stops) => ({
      type: 'Feature',
      properties: {},
      geometry: { type: 'LineString', coordinates: stops.map(([lat, lon]) => [lon, lat]) },
    })),
})

/** The first `share` (0 to 1) of a way, by length. */
function partOf(stops: readonly Stop[], share: number): Stop[] {
  const lengths = stops
    .slice(1)
    .map(([lat, lon], i) => Math.hypot(lat - stops[i][0], lon - stops[i][1]))
  let left = share * lengths.reduce((a, b) => a + b, 0)
  const out: Stop[] = [stops[0]]
  for (const [i, length] of lengths.entries()) {
    const [a, b] = [stops[i], stops[i + 1]]
    if (left <= length) {
      const t = length ? left / length : 1
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])
      break
    }
    out.push(b)
    left -= length
  }
  return out
}

/** An arrowhead pointing right, which the map turns along the line it sits on. */
function arrow() {
  const size = 40
  const data = new Uint8Array(size * size * 4)
  // How far inside the arrowhead a point is, in px: its notched back, then its two sides.
  const inside = (x: number, y: number) => {
    const off = Math.abs(y - size / 2)
    return Math.min(x - 6 - Math.max(0, 7 - off * 0.55), (36 - x) * 0.47 - off * 0.88)
  }
  const [line, edge] = [
    [156, 28, 54],
    [255, 248, 230],
  ]
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const d = inside(x + 0.5, y + 0.5)
      if (d <= -3) continue
      const alpha = Math.min(1, d + 3)
      const share = Math.min(1, Math.max(0, d + 0.5))
      const color = line.map((c, i) => Math.round(c * share + edge[i] * (1 - share)))
      data.set([...color, Math.round(alpha * 255)], (y * size + x) * 4)
    }
  return { width: size, height: size, data }
}

/** Arrowheads along a way, showing which way the army went. */
const arrowLayer = (id: string, size: number, spacing: number, opacity: number) => ({
  id,
  type: 'symbol' as const,
  layout: {
    'symbol-placement': 'line' as const,
    'symbol-spacing': spacing,
    'icon-image': ARROW,
    'icon-size': size,
    'icon-rotation-alignment': 'map' as const,
    // Always drawn, and never in the way of a name.
    'icon-allow-overlap': true,
    'icon-ignore-placement': true,
  },
  paint: { 'icon-opacity': opacity },
})

/** The ways of a step, and those of the steps before it that stay on the map. */
function waysOf(story: Story, step: number): { behind: Way[]; ahead: Way[] } {
  const before = story.steps.slice(0, step)
  const { march = [], routes = [] } = story.steps[step]
  const over = story.steps.slice(0, step + 1).some((s) => s.marchOver)
  const marched = over ? [] : before.flatMap((s) => s.march ?? [])
  return {
    behind: [marched, ...(story.lingers ? before.flatMap((s) => s.routes ?? []) : [])],
    ahead: [...(march.length ? [[...marched.slice(-1), ...march]] : []), ...routes],
  }
}

/** The ways of the story: faint up to this step, and drawn on through it, with arrows. */
function useRoute(map: MlMap, story: Story, step: number) {
  const { behind, ahead } = useMemo(() => waysOf(story, step), [story, step])
  const past = useMemo(() => lines(behind), [behind])
  const whole = useMemo(() => lines(ahead), [ahead])
  const casing = { 'line-join': 'round', 'line-cap': 'round' } as const
  // The arrows appear once the line has been drawn to its end.
  const [drawn, setDrawn] = useState<readonly Way[] | null>(null)
  // Before the layers that draw with it are added.
  useEffect(() => {
    if (!map.hasImage(ARROW)) map.addImage(ARROW, arrow(), { pixelRatio: 2 })
  }, [map])
  useGeoJsonLayer(map, 'story-past', past, [
    {
      id: 'story-past',
      type: 'line',
      layout: casing,
      paint: { 'line-color': '#5b2130', 'line-width': 1.5, 'line-opacity': 0.55 },
    },
    arrowLayer('story-past-arrows', 0.6, 140, 0.6),
  ])
  useGeoJsonLayer(map, 'story-march', whole, [
    {
      id: 'story-march-casing',
      type: 'line',
      layout: casing,
      paint: { 'line-color': '#fff8e6', 'line-width': 5.5, 'line-opacity': 0.85 },
    },
    {
      id: 'story-march',
      type: 'line',
      layout: casing,
      paint: { 'line-color': '#9c1c36', 'line-width': 3 },
    },
  ])
  useGeoJsonLayer(map, 'story-march-arrows', drawn === ahead ? whole : EMPTY, [
    arrowLayer('story-march-arrows', 1, 90, 1),
  ])
  useEffect(() => {
    if (!ahead.length) return
    const source = map.getSource<GeoJSONSource>('story-march')
    if (!source) return
    const start = performance.now()
    let frame = 0
    const draw = (now: number) => {
      const t = reducedMotion() ? 1 : Math.min(1, Math.max(0, now - start) / MARCH_MS)
      source.setData(t < 1 ? lines(ahead.map((way) => partOf(way, t))) : whole)
      if (t < 1) frame = requestAnimationFrame(draw)
      else setDrawn(ahead)
    }
    draw(start)
    return () => cancelAnimationFrame(frame)
  }, [map, ahead, whole])
}

/** Pixels across per root of a person: five million people fill a small part of any screen. */
function peopleScale(map: MlMap): number {
  const { clientWidth, clientHeight } = map.getContainer()
  return clamp(Math.min(clientWidth, clientHeight) * 0.055, 20, 46) / Math.sqrt(5_000_000)
}

/** The places the step names; a tap opens a note, which Play waits for. */
function usePlaces(map: MlMap, story: Story, step: number) {
  const now = story.steps[step].places
  const data = useMemo(
    () =>
      pointFeatures(
        now.map((id) => story.places[id]),
        ({ name, kind, note, wiki, people = 0 }) => ({
          name,
          dot: dotOf(kind),
          note,
          wiki,
          people,
        }),
      ),
    [story, now],
  )
  const earlier = useMemo(() => {
    if (!story.lingers) return EMPTY
    const ids = new Set(story.steps.slice(0, step).flatMap((s) => s.places))
    const places = [...ids].filter((id) => !now.includes(id)).map((id) => story.places[id])
    return pointFeatures(
      places.filter((p) => staysOn(p.kind)),
      ({ kind }) => ({ dot: dotOf(kind) }),
    )
  }, [story, step, now])
  useGeoJsonLayer(map, 'story-earlier', earlier, [
    {
      id: 'story-earlier',
      type: 'circle',
      paint: {
        'circle-radius': 4,
        'circle-color': [
          'case',
          ['==', ['get', 'dot'], 'harm'],
          PLACE_COLORS.harm,
          PLACE_COLORS.city,
        ] as never,
        'circle-opacity': 0.75,
        'circle-stroke-color': '#2e2110',
        'circle-stroke-width': 1,
      },
    },
  ])
  useGeoJsonLayer(map, 'story-people', data, [
    {
      id: 'story-people',
      type: 'circle',
      filter: ['>', ['get', 'people'], 0],
      paint: {
        // By area: a circle twice as wide stands for four times as many people.
        'circle-radius': ['*', peopleScale(map), ['sqrt', ['get', 'people']]] as never,
        'circle-color': PLACE_COLORS.harm,
        'circle-opacity': 0.35,
        'circle-stroke-color': PLACE_COLORS.harm,
        'circle-stroke-width': 1.5,
      },
    },
  ])
  const harm = ['==', ['get', 'dot'], 'harm']
  useGeoJsonLayer(map, 'story-places', data, [
    {
      id: 'story-places',
      type: 'circle',
      paint: {
        'circle-radius': ['case', harm, 7, 5.5] as never,
        'circle-color': [
          'case',
          harm,
          PLACE_COLORS.harm,
          ['==', ['get', 'dot'], 'event'],
          PLACE_COLORS.event,
          PLACE_COLORS.city,
        ] as never,
        'circle-stroke-color': '#2e2110',
        'circle-stroke-width': 1.5,
      },
    },
    {
      id: 'story-place-names',
      type: 'symbol',
      layout: {
        'text-field': ['get', 'name'],
        'text-font': BOLD_LABEL_FONT,
        'text-size': 14,
        'text-variable-anchor': ['left', 'right', 'bottom', 'top'],
        'text-radial-offset': 0.8,
        'text-justify': 'auto',
        'text-padding': 1,
      },
      paint: {
        'text-color': '#4a0f1d',
        'text-halo-color': '#fff8e6',
        'text-halo-width': 2,
      },
    },
    {
      // A finger's width round each dot.
      id: PLACES_HIT,
      type: 'circle',
      paint: { 'circle-radius': 20, 'circle-color': '#000000', 'circle-opacity': 0 },
    },
  ])

  const open = useRef<Popup | null>(null)
  usePopupOnClick(
    map,
    PLACES_HIT,
    (p) => ({ title: String(p.name), detail: String(p.note), url: articleUrl(String(p.wiki)) }),
    (popup) => {
      open.current = popup
      const { setReading } = useStoryStore.getState()
      setReading(true)
      popup.on('close', () => {
        if (open.current !== popup) return
        open.current = null
        setReading(false)
      })
    },
  )
  // A note belongs to its step.
  useEffect(
    () => () => {
      open.current?.remove()
    },
    [story, step],
  )
}
