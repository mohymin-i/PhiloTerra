import type { LayerDef } from '../types'
import { DeepTimePanel } from './DeepTimePanel'
import { DeepTimeMapLayer } from './DeepTimeMapLayer'
import { atlas, snapMa } from '../../data/deepTime'
import { sampleMap } from '../../deeptime/paleoMap'
import { DEEP_TIME_DEFAULT_MA, PREHISTORY_MIN_YEAR, yearToMa } from '../../time/time'

export const deepTimeLayer: LayerDef = {
  id: 'deeptime',
  name: 'The Earth in deep time',
  category: 'History',
  description:
    'Continents, seas and mountains from 540 million to 4 million years ago, when pre-history begins, from maps drawn by geologists (switch the slider to Deep time).',
  // Deep time picks up where pre-history ends.
  supportsYear: (year) => year < PREHISTORY_MIN_YEAR,
  Panel: DeepTimePanel,
  leadsPanel: true,
  MapLayer: DeepTimeMapLayer,
  hidesPlaceMarker: true,
  async placeAt(lat, lon, year) {
    const ma = snapMa(yearToMa(year))
    const [today, surface] = await Promise.all([
      atlas.presentPosition(lat, lon, ma),
      atlas.surfaceAt(ma),
    ])
    if (today) return { lat: today.lat, lon: today.lon }
    return {
      none:
        sampleMap(surface.heights, lat, lon) < 0
          ? "The plate model carries back the continents and only part of the ocean floor, so this sea floor can't be traced to today's Earth. Much of the old floor has sunk into the mantle since."
          : "The plate model can't trace this ground to today's Earth.",
    }
  },
  async mapPosition(lat, lon, year) {
    const p = await atlas.paleoPosition(lat, lon, snapMa(yearToMa(year)))
    return p.kind === 'moved' ? { lat: p.lat, lon: p.lon } : null
  },
  // The opening moment too, so switching to deep time shows it at once (and
  // it is there to fall back on if another moment won't load).
  preload: () => Promise.all([atlas.preload(), atlas.surfaceAt(DEEP_TIME_DEFAULT_MA)]),
}
