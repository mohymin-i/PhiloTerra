import type { LayerDef } from '../types'
import { DeepTimePanel } from './DeepTimePanel'
import { DeepTimeMapLayer } from './DeepTimeMapLayer'
import { atlas, snapMa } from '../../data/deepTime'
import { sampleMap } from '../../deeptime/paleoMap'
import { DEEP_TIME_DEFAULT_MA, HISTORICAL_MIN_YEAR, yearToMa } from '../../time/time'

export const deepTimeLayer: LayerDef = {
  id: 'deeptime',
  name: 'The Earth in deep time',
  category: 'History',
  description:
    'Continents, seas and mountains from 540 million years ago until history begins, 12,000 years ago, from maps drawn by geologists (switch the slider to Deep time).',
  // Deep time picks up where history ends.
  supportsYear: (year) => year < HISTORICAL_MIN_YEAR,
  Panel: DeepTimePanel,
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
          ? "This sea floor can't be traced to today's Earth: the plate model carries back the continents but only part of the ocean floor, and much of that floor has since sunk into the mantle."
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
