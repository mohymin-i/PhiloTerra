import type { LayerDef } from '../types'
import { EventsPanel } from './EventsPanel'
import { EventsMapLayer } from './EventsMapLayer'
import { preloadEventsIndex } from '../../data/history'
import { PREHISTORY_MIN_YEAR } from '../../time/time'

export const eventsLayer: LayerDef = {
  id: 'events',
  name: 'Events & foundings',
  category: 'History',
  description:
    'Events (red) and places founded or built (green) around the time. Zoom in for more.',
  supportsYear: (year) => year >= PREHISTORY_MIN_YEAR,
  Panel: EventsPanel,
  MapLayer: EventsMapLayer,
  preload: preloadEventsIndex,
}
