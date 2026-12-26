import { useEffect, useMemo, useState } from 'react'
import type { Map as MlMap } from 'maplibre-gl'
import { MapLayerStatus } from '../../components/ui'
import { useLastDefined } from '../../lib/useLastDefined'
import { useSettledValue } from '../../lib/useSettledValue'
import { areaLayerSlot, hideBaseLayers } from '../../map/baseLayers'
import { BOLD_LABEL_FONT, EMPTY, useGeoJsonLayer } from '../../map/useGeoJsonLayer'
import type { MapLayerProps } from '../types'
import { boxesAround, type Box } from '../../lib/polygons'
import { borderLabels, borderMapData, isModernBorder } from './mapData'
import { BEFORE_BORDERS, useBorders } from './useBorders'

const AREA_LAYERS = ['borders-fill', 'borders-line']

export function BordersMapLayer({ map, year }: MapLayerProps) {
  // Load a snapshot once the slider rests, not one for every snapshot a drag crosses.
  const { period, ...query } = useBorders(useSettledValue(year))
  // Keep the previous snapshot on the map until the next one arrives, instead of a blank globe.
  // Before the first maps there is no next one: the map is left without borders.
  const last = useLastDefined(query.data)
  const data = period === null ? undefined : last
  const drawn = useMemo(() => (data ? borderMapData(data) : null), [data])
  const view = useViewBox(map)
  const labels = useMemo(() => (drawn ? borderLabels(drawn.polities, view) : EMPTY), [drawn, view])

  // Today's borders and country names would mix with the historical ones.
  useEffect(() => hideBaseLayers(map, isModernBorder), [map])

  // Areas and outlines go under the base map's water, which trims the data's
  // coarse coastlines to the real ones (or above a raster overlay that covers
  // it, see areaLayerSlot). Labels go on top.
  const slot = useAreaSlot(map)
  useGeoJsonLayer(
    map,
    'borders',
    drawn?.areas ?? EMPTY,
    [
      {
        id: 'borders-fill',
        type: 'fill',
        // No antialiasing: where data splits a polity at ±180°, the two halves' soft
        // edges would overlap in a visible seam. Every other edge has a border line
        // or the base map's water over it.
        paint: { 'fill-color': ['get', 'tint'], 'fill-opacity': 0.3, 'fill-antialias': false },
      },
    ],
    slot,
  )
  useGeoJsonLayer(
    map,
    'borders-outline',
    drawn?.outlines ?? EMPTY,
    [
      {
        id: 'borders-line',
        type: 'line',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        // Each border once (shared edges are stored once), so it's one clean line.
        paint: {
          'line-color': '#7a5a34',
          'line-width': ['interpolate', ['linear'], ['zoom'], 1, 0.6, 4, 1.1, 8, 2],
        },
      },
    ],
    slot,
  )
  useEffect(() => {
    for (const id of AREA_LAYERS) if (map.getLayer(id)) map.moveLayer(id, slot)
  }, [map, slot])

  useGeoJsonLayer(map, 'borders-labels', labels, [
    {
      id: 'borders-labels',
      type: 'symbol',
      layout: {
        'text-field': ['get', 'name'],
        'text-font': BOLD_LABEL_FONT,
        // Readable at every zoom; bigger polities get bigger names (`weight`, 0–1).
        'text-size': [
          'interpolate',
          ['linear'],
          ['zoom'],
          1,
          ['interpolate', ['linear'], ['get', 'weight'], 0, 12, 1, 16],
          4,
          ['interpolate', ['linear'], ['get', 'weight'], 0, 13, 1, 18],
          8,
          ['interpolate', ['linear'], ['get', 'weight'], 0, 15, 1, 22],
        ],
        'text-max-width': 9,
        'text-line-height': 1.1,
        'text-letter-spacing': 0.02,
        'text-padding': 1,
        // Centred on the polity; where that spot is taken, just above or below it
        // rather than not at all.
        'text-variable-anchor': ['center', 'top', 'bottom'],
        'text-radial-offset': 0.5,
        // Where labels still collide, the bigger polity keeps its name.
        'symbol-sort-key': ['-', ['get', 'area']],
      },
      paint: {
        'text-color': '#2e2110',
        'text-halo-color': '#fff8e6',
        'text-halo-width': 1.6,
        'text-halo-blur': 0.4,
      },
    },
  ])
  if (period === null) {
    return (
      <div className="map-status panel" role="status">
        {BEFORE_BORDERS}
      </div>
    )
  }
  return <MapLayerStatus query={query} what="the historical borders" />
}

/**
 * The visible area once the map stops moving (two boxes across the
 * antimeridian), or null when zoomed out to the whole globe, where labels
 * needn't follow the view. Measured from points on screen, inset from the
 * edges (where the panels sit): the globe projection's getBounds() is far
 * wider than what's visible.
 */
function viewBox(map: MlMap): Box[] | null {
  if (map.getZoom() < 3) return null
  const { clientWidth: w, clientHeight: h } = map.getContainer()
  const points = [0.12, 0.5, 0.88].flatMap((fx) =>
    [0.15, 0.5, 0.8].map((fy) =>
      map
        .unproject([fx * w, fy * h])
        .wrap()
        .toArray(),
    ),
  )
  return boxesAround(points)
}

function useViewBox(map: MlMap): Box[] | null {
  const [box, setBox] = useState(() => viewBox(map))
  useEffect(() => {
    const update = () => setBox(viewBox(map))
    map.on('moveend', update)
    return () => {
      map.off('moveend', update)
    }
  }, [map])
  return box
}

/** `areaLayerSlot`, kept up to date as overlays come and go. */
function useAreaSlot(map: MlMap): string | undefined {
  const [slot, setSlot] = useState(() => areaLayerSlot(map, AREA_LAYERS))
  useEffect(() => {
    const update = () => setSlot(areaLayerSlot(map, AREA_LAYERS))
    map.on('styledata', update)
    return () => {
      map.off('styledata', update)
    }
  }, [map])
  return slot
}
