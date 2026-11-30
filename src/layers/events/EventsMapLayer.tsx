import { useEffect, useMemo, useState } from 'react'
import type { Map as MlMap } from 'maplibre-gl'
import { MapLayerStatus } from '../../components/ui'
import { eventsAround, eventsInBBox } from '../../data/history'
import { bboxFromBounds, type BBox } from '../../lib/geo'
import { useLastDefined } from '../../lib/useLastDefined'
import { useQuery } from '../../lib/useQuery'
import { usePopupOnClick } from '../../map/usePopupOnClick'
import {
  INTERACTIVE_PREFIX,
  LABEL_FONT,
  pointFeatures,
  useGeoJsonLayer,
} from '../../map/useGeoJsonLayer'
import { wikidataArticleUrl } from '../../lib/wiki'
import { formatCalendarYear } from '../../time/time'
import type { MapLayerProps } from '../types'

const SOURCE = 'events'
const DOTS = `${INTERACTIVE_PREFIX}events`
/** Below this zoom the viewport covers too many tiles to load. */
const EVENTS_MIN_ZOOM = 5
const MAX_SHOWN = 400

/** The area in view, or null when zoomed out too far to load it. */
function viewBox(map: MlMap): BBox | null {
  if (map.getZoom() < EVENTS_MIN_ZOOM) return null
  const b = map.getBounds()
  return bboxFromBounds(b.getSouth(), b.getWest(), b.getNorth(), b.getEast())
}

/**
 * Events and foundings in the current view that fall "around" the slider's
 * year. Tiles load as the view moves; moving the slider only re-filters.
 */
export function EventsMapLayer({ map, year }: MapLayerProps) {
  const [box, setBox] = useState(() => viewBox(map))
  useEffect(() => {
    const onMove = () => setBox(viewBox(map))
    map.on('moveend', onMove)
    return () => {
      map.off('moveend', onMove)
    }
  }, [map])

  const key = box && `events:${box.south},${box.west},${box.north},${box.east}`
  const query = useQuery(key, () => eventsInBBox(box!))
  // Keep the last view's dots while the next view loads; none when zoomed out.
  const loaded = useLastDefined(query.data)
  const events = box ? loaded : undefined

  const geojson = useMemo(() => {
    // Most notable first, so the cap keeps the best-known.
    const visible = events && eventsAround(events, year).slice(0, MAX_SHOWN)
    return pointFeatures(visible, (e) => ({
      id: e.id,
      label: `${e.name} (${formatCalendarYear(e.year)})`,
      founded: e.kind === 'founded',
      rank: e.sitelinks,
    }))
  }, [events, year])

  useGeoJsonLayer(map, SOURCE, geojson, [
    {
      id: DOTS,
      type: 'circle',
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['get', 'rank'], 8, 4, 100, 8],
        'circle-color': ['case', ['get', 'founded'], '#3fb68b', '#e5484d'],
        'circle-stroke-color': '#fff',
        'circle-stroke-width': 1.2,
      },
    },
    {
      id: `${SOURCE}-labels`,
      type: 'symbol',
      layout: {
        'text-field': ['get', 'label'],
        'text-font': LABEL_FONT,
        'text-size': 11,
        'text-offset': [0, 1],
        'text-anchor': 'top',
        'text-optional': true,
        'symbol-sort-key': ['-', 0, ['get', 'rank']],
      },
      paint: { 'text-color': '#3a1214', 'text-halo-color': '#fff', 'text-halo-width': 1.2 },
    },
  ])

  usePopupOnClick(map, DOTS, (p) => ({
    title: String(p.label),
    url: wikidataArticleUrl(Number(p.id)),
  }))

  return <MapLayerStatus query={query} what="events for this area" />
}
