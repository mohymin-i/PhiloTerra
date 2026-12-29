import { useEffect, useMemo, useRef, useState } from 'react'
import { addProtocol, removeProtocol, type Map as MlMap } from 'maplibre-gl'
import type { ExpressionSpecification, FilterSpecification } from 'maplibre-gl'
import type { FeatureCollection } from 'geojson'
import { coastlinesCaveat, coastNotesAt } from '../coastlines/notes'
import { LOST_LAND, TILE_SIZE, WATER } from '../coastlines/render'
import { MapLayerStatus, StatusSlot } from '../components/ui'
import { COAST_MAX_ZOOM, coastlines } from '../data/coastlines'
import { seaLevelAt } from '../data/earth'
import { interpolate } from '../lib/math'
import { useQuery } from '../lib/useQuery'
import { useSettledValue } from '../lib/useSettledValue'
import { useAppStore } from '../state/store'
import { aboveWaterId, COAST_RASTER_PREFIX } from './baseLayers'
import { SwapLayers } from './swapLayers'
import { tilePng } from './tilePng'
import {
  EMPTY,
  INTERACTIVE_PREFIX,
  LABEL_FONT,
  pointFeatures,
  useGeoJsonLayer,
} from './useGeoJsonLayer'
import { usePopupOnClick } from './usePopupOnClick'

const PROTOCOL = 'ptcoast'
const TILE_URL = /^ptcoast:\/\/(\d+)\/(\d+)\/(\d+)\/(\d+)$/
const NOTES = `${INTERACTIVE_PREFIX}coast-notes`
const MAPPED = 'coast-mapped'
const rgb = (c: readonly number[]) => `rgb(${c.join()})`

/** From here on the coasts are today's, but for the Aral Sea and the Dutch polders. */
const MODEL_UNTIL = 1900
const MAPPED_UNTIL = 1994

/** The moment whose coasts to draw (years before 1950), or null for today's: close moments share tiles. */
function coastMoment(year: number): number | null {
  if (year >= MODEL_UNTIL) return null
  const bp = 1950 - year
  const step = bp < 26_000 ? 100 : bp < 100_000 ? 500 : 1000
  return Math.max(step, Math.round(bp / step) * step)
}

const duringYear = (year: number): FilterSpecification => [
  'all',
  ['<=', ['get', 'from'], year],
  ['>', ['get', 'to'], year],
]

/**
 * The coastlines of the slider's time, over the base map's water: always on,
 * as today's would be wrong. Deep time draws its own Earth instead.
 */
export function PastCoastlines({ map, year }: { map: MlMap; year: number }) {
  const settled = useSettledValue(year)
  const moment = coastMoment(settled)
  const needsMaps = settled < MAPPED_UNTIL && settled >= -5499

  // What every tile needs, so a failure shows once, with Try again, not as missing tiles.
  const model = useQuery(moment === null ? null : `coastlines:${moment}`, async () => {
    await Promise.all([coastlines.earthAt(moment!), needsMaps && coastlines.mapped()])
    return moment
  })
  const maps = useQuery(needsMaps ? 'coastlines:mapped' : null, coastlines.mapped)
  const index = useQuery(moment === null ? null : 'coastlines:index', coastlines.index)

  const swap = useRef<SwapLayers | null>(null)
  useEffect(() => {
    addProtocol(PROTOCOL, async (request) => {
      const m = TILE_URL.exec(request.url)
      if (!m) throw new Error(`Not a coastline tile: ${request.url}`)
      const pixels = await coastlines.tile(+m[1], +m[2], +m[3], +m[4])
      return { data: await (pixels ? tilePng(pixels) : clearTile()) }
    })
    return () => removeProtocol(PROTOCOL)
  }, [])
  const on = moment !== null
  useEffect(() => {
    if (!on) return
    const layers = new SwapLayers(
      map,
      (bp, n, before) => {
        const id = `${COAST_RASTER_PREFIX}${n}`
        map.addSource(id, {
          type: 'raster',
          tiles: [`${PROTOCOL}://${bp}/{z}/{x}/{y}`],
          tileSize: TILE_SIZE,
          maxzoom: COAST_MAX_ZOOM,
        })
        map.addLayer(
          { id, type: 'raster', source: id, paint: { 'raster-fade-duration': 0 } },
          before,
        )
        return { source: id, layers: [id] }
      },
      () => (map.getLayer(MAPPED) ? MAPPED : aboveWaterId(map)),
    )
    swap.current = layers
    return () => {
      swap.current = null
      layers.dispose()
    }
  }, [map, on])
  const ready = model.data
  useEffect(() => {
    if (ready !== undefined && ready !== null) swap.current?.show(ready)
  }, [map, on, ready])

  const shapes = useMemo<FeatureCollection>(
    () => (maps.data ? { type: 'FeatureCollection', features: maps.data.features } : EMPTY),
    [maps.data],
  )
  useGeoJsonLayer(
    map,
    MAPPED,
    shapes,
    [
      {
        id: MAPPED,
        type: 'fill',
        filter: duringYear(year),
        paint: {
          'fill-color': [
            'match',
            ['get', 'kind'],
            'sea',
            rgb(WATER),
            rgb(LOST_LAND),
          ] as ExpressionSpecification,
          'fill-antialias': false,
        },
      },
    ],
    aboveWaterId(map),
  )
  useEffect(() => {
    if (map.getLayer(MAPPED)) map.setFilter(MAPPED, duringYear(year))
  }, [map, year])

  const notes = useMemo(
    () =>
      pointFeatures(coastNotesAt(settled), ({ name, label, detail, url }) => ({
        name,
        label,
        detail,
        url,
      })),
    [settled],
  )
  useGeoJsonLayer(map, 'coast-notes', notes, [
    {
      id: NOTES,
      type: 'symbol',
      layout: {
        'text-field': [
          'format',
          ['get', 'name'],
          { 'font-scale': 1 },
          '\n',
          {},
          ['get', 'label'],
          { 'font-scale': 0.8 },
        ],
        'text-font': LABEL_FONT,
        'text-size': ['interpolate', ['linear'], ['zoom'], 1, 12, 6, 15],
        'text-max-width': 10,
        'text-padding': 8,
      },
      paint: {
        'text-color': '#7a3b12',
        'text-halo-color': '#fff8e6',
        'text-halo-width': 1.6,
      },
    },
  ])
  usePopupOnClick(map, NOTES, (p) => ({
    title: String(p.name),
    detail: String(p.detail),
    url: String(p.url),
  }))

  return (
    <>
      <MapLayerStatus query={model} what="the coastlines of this time" />
      {!model.error && <MapLayerStatus query={maps} what="the mapped coastlines" />}
      <Caveat
        year={settled}
        mean={
          seaLevelAt(settled) ??
          (index.data && 1950 - settled > 80_000
            ? interpolate(index.data.mean, 1950 - settled)
            : null)
        }
      />
    </>
  )
}

let clear: Promise<ArrayBuffer> | null = null
/** Most tiles have nothing to draw: they share one clear picture. A copy each, as MapLibre takes it over. */
async function clearTile(): Promise<ArrayBuffer> {
  clear ??= tilePng(new Uint8ClampedArray(4 * 4 * 4))
  return (await clear).slice(0)
}

/** How sure the coastlines are, until it is put away (it comes back where what it says changes). */
function Caveat({ year, mean }: { year: number; mean: number | null }) {
  const units = useAppStore((s) => s.units)
  const [seen, setSeen] = useState<string[]>([])
  const text = coastlinesCaveat(year, mean, units)
  // What it warns of, whatever the figures.
  const kind = text?.slice(0, 30)
  return (
    <StatusSlot>
      {text && kind && !seen.includes(kind) && (
        <div className="map-status panel">
          {text}{' '}
          <button className="link-button" onClick={() => setSeen([...seen, kind])}>
            OK
          </button>
        </div>
      )}
    </StatusSlot>
  )
}
