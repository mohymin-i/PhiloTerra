import type { LayerDef } from '../types'
import { EventsMapLayer } from './EventsMapLayer'
import { EventsPanel } from './EventsPanel'

export const eventsLayer: LayerDef = {
  id: 'events',
  name: 'Events & foundings',
  category: 'History',
  description:
    'Dated events (red) and places founded or built (green) around the selected time. Zoom in to see them on the map.',
  supportsYear: (year) => year >= -4000,
  Panel: EventsPanel,
  MapLayer: EventsMapLayer,
}
