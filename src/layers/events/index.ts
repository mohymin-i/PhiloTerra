import type { LayerDef } from '../types'
import { EventsPanel } from './EventsPanel'
import { EventsMapLayer } from './EventsMapLayer'
import { preloadEventsIndex } from '../../data/history'
import { HISTORICAL_MIN_YEAR } from '../../time/time'

export const eventsLayer: LayerDef = {
  id: 'events',
  name: 'Events & foundings',
  category: 'History',
  description:
    'Dated events (red) and places founded or built (green) around the selected time. Zoom in to see them on the map: the best known first, and more as you get closer.',
  supportsYear: (year) => year >= HISTORICAL_MIN_YEAR,
  Panel: EventsPanel,
  MapLayer: EventsMapLayer,
  preload: preloadEventsIndex,
}
