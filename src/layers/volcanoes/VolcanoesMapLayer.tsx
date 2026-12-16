import { useEffect, useMemo, useRef } from 'react'
import type { ExpressionSpecification } from 'maplibre-gl'
import { MapLayerStatus } from '../../components/ui'
import { eruptionState, loadVolcanoes, recentlyActive, type Volcano } from '../../data/earth'
import { useQuery } from '../../lib/useQuery'
import { INTERACTIVE_PREFIX, pointFeatures, useGeoJsonLayer } from '../../map/useGeoJsonLayer'
import { usePopupOnClick } from '../../map/usePopupOnClick'
import { nowYear } from '../../time/time'
import type { MapLayerProps } from '../types'
import { eruptionText } from './eruptionText'

const DOTS = `${INTERACTIVE_PREFIX}volcanoes`

/** Which volcanoes were erupting in the year, and which had erupted in the century before. */
function activity(volcanoes: Volcano[] | undefined, year: number) {
  const erupting: number[] = []
  const recent: number[] = []
  for (const v of volcanoes ?? []) {
    const state = eruptionState(v, year)
    if (state && 'erupting' in state) erupting.push(v.id)
    else if (recentlyActive(v, year)) recent.push(v.id)
  }
  return { erupting, recent }
}

type Activity = ReturnType<typeof activity>

const isIn = (ids: number[]): ExpressionSpecification => ['in', ['get', 'id'], ['literal', ids]]
const radius = (a: Activity): ExpressionSpecification => [
  'case',
  isIn(a.erupting),
  6.5,
  isIn(a.recent),
  5,
  3.5,
]
const color = (a: Activity): ExpressionSpecification => [
  'case',
  ['any', isIn(a.erupting), isIn(a.recent)],
  '#c2361f',
  '#8a7f74',
]

/** "Stratovolcano, Italy · erupting since 1913" */
function describe(v: Volcano, year: number): string {
  const present = Math.floor(year) >= Math.floor(nowYear())
  const what = [v.type, v.country].filter(Boolean).join(', ')
  return `${what ? `${what} · ` : ''}${eruptionText(v, year, present)}`
}

/**
 * Holocene volcanoes. Those erupting in the slider's year are large and red,
 * those that had erupted in the century before red, the rest muted.
 */
export function VolcanoesMapLayer({ map, year }: MapLayerProps) {
  const query = useQuery('volcanoes', loadVolcanoes)
  // The data doesn't depend on the year: highlighting is a paint expression.
  const geojson = useMemo(
    () => pointFeatures(query.data, (v) => ({ id: v.id, name: v.name })),
    [query.data],
  )
  // Worked out once per calendar year, not on every step of a drag through its days.
  const calendarYear = Math.floor(year)
  const active = useMemo(() => activity(query.data, calendarYear), [query.data, calendarYear])

  useGeoJsonLayer(map, 'volcanoes', geojson, [
    {
      id: DOTS,
      type: 'circle',
      paint: {
        'circle-radius': radius(active),
        'circle-color': color(active),
        'circle-stroke-color': '#fff',
        'circle-stroke-width': 1,
      },
    },
  ])

  // Re-colour for the slider year without re-uploading the data to the map.
  useEffect(() => {
    if (!map.getLayer(DOTS)) return
    map.setPaintProperty(DOTS, 'circle-radius', radius(active))
    map.setPaintProperty(DOTS, 'circle-color', color(active))
  }, [map, active])

  // The popup says how the volcano stood at the moment it's opened.
  const latest = useRef({ year, byId: new Map<number, Volcano>() })
  const byId = useMemo(() => new Map(query.data?.map((v) => [v.id, v])), [query.data])
  useEffect(() => {
    latest.current = { year, byId }
  }, [year, byId])

  usePopupOnClick(map, DOTS, (p) => {
    const v = latest.current.byId.get(Number(p.id))
    return { title: String(p.name), detail: v && describe(v, latest.current.year) }
  })
  return <MapLayerStatus query={query} what="volcanoes" />
}
