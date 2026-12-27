import { useEffect, useMemo } from 'react'
import type { ExpressionSpecification, FilterSpecification, LayerSpecification } from 'maplibre-gl'
import { MapLayerStatus } from '../../components/ui'
import {
  DATED_COLOR,
  datedWindow,
  findName,
  formatSpan,
  loadDatedSites,
  loadEarlySites,
  SPECIES,
  TOOLS_COLOR,
  yearsBefore1950,
} from '../../data/prehistory'
import { useQuery } from '../../lib/useQuery'
import { hideBaseLayers } from '../../map/baseLayers'
import { INTERACTIVE_PREFIX, pointFeatures, useGeoJsonLayer } from '../../map/useGeoJsonLayer'
import { usePopupOnClick } from '../../map/usePopupOnClick'
import { isModernBorder } from '../borders/mapData'
import type { MapLayerProps } from '../types'
import { FarmingAreas } from './FarmingAreas'

const DATED = `${INTERACTIVE_PREFIX}prehistory-dated`
const TOOLS = `${INTERACTIVE_PREFIX}prehistory-tools`
const FOSSILS = `${INTERACTIVE_PREFIX}prehistory-fossils`

/** What the base map draws that wasn't there: countries, roads and buildings. Towns stay, to find one's way by. */
const isModern = (layer: LayerSpecification) =>
  isModernBorder(layer) ||
  ('source-layer' in layer &&
    /^(transportation|transportation_name|aeroway|aerodrome_label|building)$/.test(
      layer['source-layer'] ?? '',
    ))

/** Finds that may date to within `window` years of a moment. */
function around(bp: number, window: number, fossils?: boolean): FilterSpecification {
  const inTime: ExpressionSpecification[] = [
    ['<=', ['get', 'to'], bp + window],
    ['>=', ['get', 'from'], bp - window],
  ]
  if (fossils !== undefined) inTime.push(['==', ['has', 'species'], fossils])
  return ['all', ...inTime]
}

/** A dot dated only to within a wide span is fainter: it may well be from another time. */
const certainty: ExpressionSpecification = [
  'case',
  ['>', ['get', 'from'], ['*', 3, ['get', 'to']]],
  0.4,
  0.95,
]

/**
 * Early humans at the slider's time: fossils coloured by species over
 * stone-tool sites and radiocarbon-dated ones. Each find is a feature with
 * its span, so moving through time only changes the filters.
 */
export function PrehistoryMapLayer({ map, year }: MapLayerProps) {
  const sites = useQuery('prehistory:sites', loadEarlySites)
  const dated = useQuery('prehistory:dated', loadDatedSites)
  const bp = yearsBefore1950(year)

  useEffect(() => hideBaseLayers(map, isModern), [map])

  const datedPoints = useMemo(
    () =>
      pointFeatures(
        dated.data?.flatMap((s) => s.spans.map(([from, to]) => ({ ...s, from, to }))),
        ({ name, from, to }) => ({ name, from, to }),
      ),
    [dated.data],
  )
  const finds = useMemo(
    () =>
      pointFeatures(
        sites.data?.flatMap((s) => s.finds.map((f) => ({ ...f, site: s, lat: s.lat, lon: s.lon }))),
        ({ site, ...f }) => ({
          name: site.name,
          detail: `${findName(f)} · ${formatSpan(f)}${site.debated ? ' (debated)' : ''}`,
          from: f.from,
          to: f.to,
          ...(site.doi && { url: `https://doi.org/${site.doi}` }),
          ...(f.species && { species: f.species, color: SPECIES[f.species].color }),
        }),
      ),
    [sites.data],
  )

  useGeoJsonLayer(map, 'prehistory-dated', datedPoints, [
    {
      id: DATED,
      type: 'circle',
      filter: around(bp, datedWindow(bp)),
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 1, 1.8, 6, 4],
        'circle-color': DATED_COLOR,
        'circle-opacity': 0.85,
        'circle-stroke-color': '#fff',
        'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 3, 0, 5, 0.8],
      },
    },
  ])
  useGeoJsonLayer(map, 'prehistory-finds', finds, [
    {
      id: TOOLS,
      type: 'circle',
      filter: around(bp, 0, false),
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 1, 2.6, 6, 5],
        'circle-color': TOOLS_COLOR,
        'circle-opacity': certainty,
        'circle-stroke-color': '#fff',
        'circle-stroke-width': 0.8,
        'circle-stroke-opacity': certainty,
      },
    },
    {
      id: FOSSILS,
      type: 'circle',
      filter: around(bp, 0, true),
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 1, 4.5, 6, 7.5],
        'circle-color': ['get', 'color'],
        'circle-stroke-color': '#fff',
        'circle-stroke-width': 1.4,
      },
    },
  ])

  useEffect(() => {
    if (map.getLayer(DATED)) map.setFilter(DATED, around(bp, datedWindow(bp)))
    if (map.getLayer(TOOLS)) map.setFilter(TOOLS, around(bp, 0, false))
    if (map.getLayer(FOSSILS)) map.setFilter(FOSSILS, around(bp, 0, true))
  }, [map, bp])

  const popup = (p: Record<string, unknown>) => ({
    title: String(p.name),
    detail: String(p.detail),
    url: p.url === undefined ? undefined : String(p.url),
  })
  usePopupOnClick(map, FOSSILS, popup)
  usePopupOnClick(map, TOOLS, popup)
  usePopupOnClick(map, DATED, (p) => ({
    title: String(p.name),
    detail: `Radiocarbon dates · ${formatSpan({ from: Number(p.from), to: Number(p.to) })}`,
  }))

  return (
    <>
      <FarmingAreas map={map} year={year} />
      <MapLayerStatus query={sites} what="fossil and stone-tool sites" />
      <MapLayerStatus query={dated} what="radiocarbon-dated sites" />
    </>
  )
}
