import type { LayerDef } from './types'
import { countryLayer } from './country'
import { volcanoesLayer } from './volcanoes'
import { speciesLayer } from './species'
import { seaLevelLayer } from './sealevel'
import { earthquakesLayer } from './earthquakes'
import { bathymetryLayer } from './bathymetry'
import { auroraLayer } from './aurora'
import { bordersLayer } from './borders'
import { dayNightLayer } from './daynight'
import { deepTimeLayer } from './deeptime'
import { eventsLayer } from './events'
import { graticuleLayer } from './graticule'
import { landformsLayer } from './landforms'
import { prehistoryLayer } from './prehistory'
import { peopleLayer } from './people'
import { nightLightsLayer } from './nightlights'
import { photosLayer } from './photos'
import { satellitesLayer } from './satellites'
import { skyLayer } from './sky'
import { weatherLayer } from './weather'
import { wikipediaLayer } from './wikipedia'

/** Every feature layer in the app, in menu order. Add new layers here. */
export const LAYERS: LayerDef[] = [
  wikipediaLayer,
  photosLayer,
  weatherLayer,
  skyLayer,
  satellitesLayer,
  auroraLayer,
  dayNightLayer,
  nightLightsLayer,
  peopleLayer,
  eventsLayer,
  bordersLayer,
  prehistoryLayer,
  deepTimeLayer,
  earthquakesLayer,
  volcanoesLayer,
  landformsLayer,
  speciesLayer,
  seaLevelLayer,
  bathymetryLayer,
  countryLayer,
  graticuleLayer,
]

export function getLayer(id: string): LayerDef | undefined {
  return LAYERS.find((l) => l.id === id)
}
