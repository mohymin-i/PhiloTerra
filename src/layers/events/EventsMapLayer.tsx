import { useEffect, useMemo, useState } from 'react'
import { Popup, type MapLayerMouseEvent } from 'maplibre-gl'
import type { FeatureCollection } from 'geojson'
import { eventAround, eventsInBBox, type HistoryEvent } from '../../data/history'
import { EMPTY, INTERACTIVE_PREFIX, LABEL_FONT, useGeoJsonLayer } from '../../map/useGeoJsonLayer'
import { wikidataArticleUrl } from '../../lib/wiki'
import { formatCalendarYear } from '../../time/time'
import type { MapLayerProps } from '../types'

const SOURCE = 'events'
const DOTS = `${INTERACTIVE_PREFIX}events`
/** Below this zoom the viewport covers too many tiles to load. */
export const EVENTS_MIN_ZOOM = 5
const MAX_SHOWN = 400

/**
 * Events and foundings in the current view that fall "around" the slider's
 * year. Tiles load as the view moves; moving the slider only re-filters.
 */
export function EventsMapLayer({ map, year }: MapLayerProps) {
  const [events, setEvents] = useState<HistoryEvent[]>([])

  useEffect(() => {
    let cancelled = false
    const load = () => {
      if (map.getZoom() < EVENTS_MIN_ZOOM) {
        setEvents([])
        return
      }
      const b = map.getBounds()
      eventsInBBox({
        south: b.getSouth(),
        north: b.getNorth(),
        west: b.getWest(),
        east: b.getEast(),
      })
        .then((list) => !cancelled && setEvents(list))
        .catch(() => {})
    }
    load()
    map.on('moveend', load)
    return () => {
      cancelled = true
      map.off('moveend', load)
    }
  }, [map])

  const geojson = useMemo<FeatureCollection>(() => {
    const visible = events.filter((e) => eventAround(e, year)).slice(0, MAX_SHOWN)
    if (visible.length === 0) return EMPTY
    return {
      type: 'FeatureCollection',
      features: visible.map((e) => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [e.lon, e.lat] },
        properties: {
          id: e.id,
          label: `${e.name} (${formatCalendarYear(e.year)})`,
          founded: e.kind === 'founded',
          rank: e.sitelinks,
        },
      })),
    }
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

  useEffect(() => {
    const onClick = (e: MapLayerMouseEvent) => {
      const f = e.features?.[0]
      if (!f || f.geometry.type !== 'Point') return
      const a = document.createElement('a')
      a.href = wikidataArticleUrl(Number(f.properties.id))
      a.target = '_blank'
      a.rel = 'noopener noreferrer'
      a.textContent = String(f.properties.label)
      new Popup({ offset: 8 })
        .setLngLat(f.geometry.coordinates as [number, number])
        .setDOMContent(a)
        .addTo(map)
    }
    map.on('click', DOTS, onClick)
    return () => {
      map.off('click', DOTS, onClick)
    }
  }, [map])

  return null
}
