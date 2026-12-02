/**
 * Why a spot on a world looks the way it does, in plain words, and places
 * on Earth that formed the same way. The words describe what the model
 * does (see models.ts) and the Earth example it follows.
 */
import { compass } from '../lib/geo'
import { formatDistance, formatHeight, formatPlateSpeed, type Units } from '../lib/units'
import type { Target } from '../state/store'
import { nowYear } from '../time/time'
import type { LandformKind } from './landforms'
import type { Probe } from './probe'
import { CONTINENTAL_KM } from './tectonics'

export interface Analog {
  /** As it reads in a sentence: "the Himalaya". */
  name: string
  /** Why it is a match, in a few words. */
  blurb: string
  /** Where to fly on Earth (from the place's Wikipedia article). */
  lat: number
  lon: number
  zoom: number
  /** Layers of the main map that show it best (ids from src/layers/registry.ts). */
  layers: string[]
}

/** Places on Earth for each landform; coordinates from their Wikipedia articles. */
export const EARTH_ANALOGS: Record<LandformKind, Analog[]> = {
  collision: [
    {
      name: 'the Himalaya',
      blurb: 'India has been pushing into Asia for about 50 million years.',
      lat: 27.9883,
      lon: 86.9253,
      zoom: 6,
      layers: ['earthquakes', 'wikipedia'],
    },
    {
      name: 'the Alps',
      blurb: 'Africa’s push into Europe crumpled them up.',
      lat: 45.8328,
      lon: 6.865,
      zoom: 7,
      layers: ['earthquakes', 'wikipedia'],
    },
  ],
  'continental-arc': [
    {
      name: 'the Andes',
      blurb: 'The Nazca Plate dives under South America.',
      lat: -32.6531,
      lon: -70.0117,
      zoom: 6,
      layers: ['volcanoes', 'earthquakes'],
    },
    {
      name: 'the Cascades',
      blurb: 'The small Juan de Fuca Plate sinks under North America.',
      lat: 46.8517,
      lon: -121.7603,
      zoom: 7,
      layers: ['volcanoes', 'earthquakes'],
    },
  ],
  'island-arc': [
    {
      name: 'the Mariana Islands',
      blurb: 'Old Pacific floor sinks under the Philippine Sea Plate.',
      lat: 16.7,
      lon: 145.78,
      zoom: 6,
      layers: ['volcanoes', 'earthquakes', 'bathymetry'],
    },
    {
      name: 'the Aleutian Islands',
      blurb: 'The Pacific Plate sinks under the North American Plate.',
      lat: 52.2,
      lon: -174.2,
      zoom: 5,
      layers: ['volcanoes', 'earthquakes', 'bathymetry'],
    },
  ],
  trench: [
    {
      name: 'the Mariana Trench',
      blurb: 'The deepest point of the oceans, almost 11 km down.',
      lat: 11.3733,
      lon: 142.5917,
      zoom: 6,
      layers: ['bathymetry', 'earthquakes'],
    },
    {
      name: 'the Peru–Chile Trench',
      blurb: 'Where the Nazca Plate starts its dive under South America.',
      lat: -23,
      lon: -71,
      zoom: 5,
      layers: ['bathymetry', 'earthquakes'],
    },
  ],
  ridge: [
    {
      name: 'the Mid-Atlantic Ridge',
      blurb: 'The Americas and Europe and Africa part a few centimetres a year.',
      lat: 30.13,
      lon: -42.13,
      zoom: 5,
      layers: ['bathymetry', 'earthquakes'],
    },
    {
      name: 'the East Pacific Rise',
      blurb: 'One of the fastest-spreading ridges, over 10 cm a year.',
      lat: -25,
      lon: -114,
      zoom: 5,
      layers: ['bathymetry', 'earthquakes'],
    },
  ],
  'ridge-island': [
    {
      name: 'Iceland',
      blurb: 'The Mid-Atlantic Ridge over a hotspot, risen above the sea.',
      lat: 65,
      lon: -18,
      zoom: 6,
      layers: ['volcanoes', 'earthquakes'],
    },
    {
      name: 'the Azores',
      blurb: 'Volcanic islands by the ridge, where three plates meet.',
      lat: 38.66,
      lon: -28.07,
      zoom: 7,
      layers: ['volcanoes', 'bathymetry'],
    },
  ],
  rift: [
    {
      name: 'the East African Rift',
      blurb: 'Africa is splitting; Lake Tanganyika fills one of its valleys.',
      lat: -6.1,
      lon: 29.5,
      zoom: 6,
      layers: ['volcanoes', 'earthquakes'],
    },
    {
      name: 'Lake Baikal',
      blurb: 'The deepest lake on Earth, in a rift pulling Siberia apart.',
      lat: 53.5,
      lon: 108,
      zoom: 6,
      layers: ['earthquakes', 'wikipedia'],
    },
  ],
  transform: [
    {
      name: 'the San Andreas Fault',
      blurb: 'The Pacific Plate slides north past North America.',
      lat: 35.1,
      lon: -119.65,
      zoom: 7,
      layers: ['earthquakes'],
    },
    {
      name: 'the North Anatolian Fault',
      blurb: 'Anatolia slides west past the Eurasian Plate.',
      lat: 41,
      lon: 35,
      zoom: 6,
      layers: ['earthquakes'],
    },
  ],
  'hotspot-island': [
    {
      name: 'Kīlauea, Hawaii',
      blurb: 'The young end of the Hawaiian chain, over the hotspot today.',
      lat: 19.4211,
      lon: -155.2868,
      zoom: 7,
      layers: ['volcanoes', 'bathymetry'],
    },
    {
      name: 'Réunion',
      blurb: 'Over the hotspot that once poured out India’s Deccan Traps.',
      lat: -21.2425,
      lon: 55.7089,
      zoom: 8,
      layers: ['volcanoes', 'bathymetry'],
    },
  ],
  'hotspot-continent': [
    {
      name: 'Yellowstone',
      blurb: 'A hotspot under North America, with a vast caldera.',
      lat: 44.4,
      lon: -110.7,
      zoom: 7,
      layers: ['volcanoes', 'earthquakes'],
    },
  ],
  seamounts: [
    {
      name: 'the Emperor Seamounts',
      blurb: 'Drowned Hawaiian volcanoes, carried north for tens of millions of years.',
      lat: 51.48,
      lon: 167.6,
      zoom: 4,
      layers: ['bathymetry'],
    },
    {
      name: 'Kauaʻi',
      blurb: 'An older Hawaiian island, carried off the hotspot and wearing down.',
      lat: 22.07,
      lon: -159.4975,
      zoom: 8,
      layers: ['volcanoes', 'bathymetry'],
    },
  ],
  'old-mountains': [
    {
      name: 'the Appalachians',
      blurb: 'Raised as continents met to form Pangaea, now worn down.',
      lat: 35.7648,
      lon: -82.2651,
      zoom: 6,
      layers: ['wikipedia'],
    },
    {
      name: 'the Urals',
      blurb: 'Where Europe and Siberia collided about 300 million years ago.',
      lat: 65.0333,
      lon: 60.1167,
      zoom: 5,
      layers: ['wikipedia'],
    },
  ],
  craton: [
    {
      name: 'the Canadian Shield',
      blurb: 'Rock up to 4 billion years old, worn flat.',
      lat: 52,
      lon: -71,
      zoom: 5,
      layers: ['wikipedia'],
    },
  ],
  accreted: [
    {
      name: 'Wrangellia',
      blurb: 'Ocean crust carried in and welded onto Alaska and British Columbia.',
      lat: 59.984,
      lon: -140.588,
      zoom: 5,
      layers: ['wikipedia'],
    },
  ],
  shelf: [
    {
      name: 'Dogger Bank, in the North Sea',
      blurb: 'Dry land in the last ice age, when the North Sea was Doggerland.',
      lat: 54.7167,
      lon: 2.7667,
      zoom: 6,
      layers: ['sealevel', 'bathymetry'],
    },
    {
      name: 'the Grand Banks of Newfoundland',
      blurb: 'A broad, shallow shelf off North America.',
      lat: 45.2369,
      lon: -50.9892,
      zoom: 6,
      layers: ['bathymetry'],
    },
  ],
  abyssal: [
    {
      name: 'the Sohm Abyssal Plain',
      blurb: 'Deep, flat floor of the North Atlantic, far from any ridge.',
      lat: 34,
      lon: -55,
      zoom: 4,
      layers: ['bathymetry'],
    },
  ],
  'shield-volcano': [
    {
      name: 'Mauna Loa',
      blurb: 'Earth’s largest active volcano, though small beside Mars’s Olympus Mons.',
      lat: 19.4794,
      lon: -155.6028,
      zoom: 8,
      layers: ['volcanoes'],
    },
  ],
}

export const LANDFORM_TITLES: Record<LandformKind, string> = {
  collision: 'Where continents collide',
  'continental-arc': 'A volcanic range above a sinking plate',
  'island-arc': 'An island arc',
  trench: 'An ocean trench',
  ridge: 'A mid-ocean ridge',
  'ridge-island': 'A ridge above the sea',
  rift: 'A rift valley',
  transform: 'Plates sliding past each other',
  'hotspot-island': 'A hotspot volcano',
  'hotspot-continent': 'A hotspot under a continent',
  seamounts: 'Old volcanoes, sinking',
  'old-mountains': 'Old mountains, worn down',
  craton: 'The old core of a continent',
  accreted: 'Crust the continent has gained',
  shelf: 'A continental shelf',
  abyssal: 'Deep ocean floor',
  'shield-volcano': 'A giant shield volcano',
}

const capitalise = (s: string) => s[0].toUpperCase() + s.slice(1)

function years(myr: number): string {
  if (myr >= 1000) return `${(myr / 1000).toFixed(1)} billion years`
  return `${Math.max(1, Math.round(myr))} million years`
}

/** Why the spot looks the way it does: a heading and a few sentences. */
export function explain(
  p: Probe,
  plateName: (plate: number) => string,
  units: Units,
): { title: string; text: string } {
  const l = p.landform
  const mine = `the ${plateName(p.plate)} Plate`
  const other =
    l.otherPlate === undefined ? 'the next plate' : `the ${plateName(l.otherPlate)} Plate`
  const rate = formatPlateSpeed(l.rateCmPerYear ?? 0, units)
  const away = l.distanceKm ? `${formatDistance(l.distanceKm, units)} away` : 'right here'
  const thick = formatDistance(p.thicknessKm, units)
  const depth = formatHeight(p.elevation, units)
  const volcano = formatHeight(p.volcanicM, units)
  const drift = `${formatPlateSpeed(p.speedCmPerYear, units)} to the ${compass(p.heading)}`

  if (p.plateCount === 1 && l.kind !== 'shield-volcano') {
    return {
      title: 'A planet in one piece',
      text:
        'This planet is too small to keep plates moving: its interior has cooled too much, so ' +
        'the crust is one solid shell, as on Mars. With nothing to push it up or pull it apart, ' +
        (p.crust === 'continental'
          ? 'the land here stands high because its crust is thick and light, floating on the mantle like a thick block of wood in water.'
          : 'the ground here lies low because its crust is thin and dense.'),
    }
  }

  const texts: Record<LandformKind, () => string> = {
    collision: () =>
      `${capitalise(mine)} and ${other} are pushing two continents into each other ${away}, ` +
      ((l.rateCmPerYear ?? 0) < 0.5
        ? 'and have all but stopped: colliding continents brake each other, and in time weld into one plate. '
        : `at ${rate}. `) +
      'Continental crust is too light to sink into the mantle, so neither gives way: it crumples ' +
      `and stacks up, here to ${thick} thick, and the thicker it gets the higher it floats. ` +
      'That is how the Himalaya rose when India ran into Asia.',
    'continental-arc': () =>
      `Ocean floor of ${other} dives under the edge of this continent ${away}, at ${rate}. As ` +
      'the slab sinks it gives off water, which melts the hot mantle above it; the magma rises ' +
      `through the continent’s edge, building volcanoes and thickening the crust, here to ${thick}, ` +
      'into a range, like the Andes above the sinking Nazca Plate.',
    'island-arc': () =>
      `Older, colder ocean floor of ${other} sinks under this plate’s younger floor ${away}, at ` +
      `${rate}. Water driven out of the sinking slab melts the mantle above it, and the magma ` +
      'builds a curving line of volcanoes on the sea floor' +
      (p.elevation > 0 ? ' that rise into islands' : ', still under the sea here') +
      ', like the Mariana Islands.',
    trench: () =>
      `Here the ocean floor bends down and dives into the mantle under ${other}, at ${rate}. ` +
      `At ${years(p.ageMyr)} old it is cold and dense enough to sink, and its weight pulls the ` +
      'rest of the plate along behind it. Trenches are the deepest places on a planet: this one ' +
      `lies ${depth} below sea level, and Earth’s Mariana Trench almost 11 km.`,
    ridge: () =>
      `${capitalise(mine)} and ${other} are pulling apart here at ${rate}. Hot mantle rises into ` +
      'the gap and partly melts as the pressure on it drops, and the magma freezes into new ocean ' +
      'floor. Young floor is hot and stands high, so the ridge is a long mountain range under the ' +
      'sea; the floor cools, shrinks and sinks as it moves away on either side, as along the ' +
      'Mid-Atlantic Ridge.',
    'ridge-island': () =>
      l.hotspot
        ? `A mid-ocean ridge sits over a hotspot here: ${mine} and ${other} pull apart at ${rate} ` +
          'while a plume of hot rock rising from deep in the mantle feeds extra magma, building ' +
          'the ridge up above the sea, like Iceland.'
        : `${capitalise(mine)} and ${other} pull apart here at ${rate}. New ocean floor forms in ` +
          'the gap, so young and hot that it stands high enough for the ridge to rise above the sea.',
    rift: () =>
      `The continent is being pulled apart here, between ${mine} and ${other}, at ${rate}. The ` +
      'crust stretches and thins, and long blocks drop down between faults into a rift valley, ' +
      'with volcanoes where magma rises. If the stretching goes on, the continent splits and the ' +
      'sea floods in to start a new ocean, as the Red Sea did; East Africa’s rift valleys are at ' +
      'an earlier stage.',
    transform: () =>
      `${capitalise(mine)} and ${other} grind past each other here at ${rate}, neither making ` +
      'crust nor destroying it. The plates stick, strain builds up, and it is released in ' +
      'earthquakes, as along the San Andreas Fault.',
    'hotspot-island': () =>
      'A plume of hot rock rising from deep in the mantle melts its way up here and builds a ' +
      `volcano ${volcano} high on the sea floor` +
      (p.elevation > 0
        ? ', breaking the surface as an island'
        : ', its top still under water here') +
      '. Its weight bends the plate down, so most of what erupts ends up below the old sea floor' +
      `. The plume stays put while ${mine} moves over it, ${drift}, so its older volcanoes are ` +
      'carried off in a line, like the Hawaiian islands.',
    'hotspot-continent': () =>
      'A plume of hot rock from deep in the mantle rises under the continent here. Its heat lifts ' +
      `the land in a broad swell and feeds volcanoes as ${mine} drifts over it, ${drift}, like ` +
      'Yellowstone.',
    seamounts: () =>
      `These volcanoes have gone quiet: ${mine} has carried them away from the hotspot or trench ` +
      'that fed them. With no new magma they sink with the cooling ocean floor and wear down' +
      (p.elevation > 0 ? '; these still reach above the sea, but in time islands drown' : '') +
      ', like the Emperor Seamounts north of Hawaii.',
    'old-mountains': () =>
      `The crust here is ${formatDistance(p.thicknessKm - CONTINENTAL_KM, units)} thicker than ` +
      'usual: the root of a mountain range raised where plates met long ago. Nothing pushes it ' +
      'up any more, so rivers wear it down; but as they take rock away the light root floats ' +
      'back up, so the land sinks only a little at a time. Old ranges last hundreds of millions ' +
      'of years as rounded hills and ridges, like the Appalachians.',
    craton: () =>
      `This crust is ${years(p.ageMyr)} old, part of the continent’s ancient core. Continental ` +
      'crust is too light to sink back into the mantle, so once made it lasts; far from plate ' +
      'edges, nothing has squeezed or stretched it for ages, and erosion has worn it low and ' +
      'flat, like the Canadian Shield.',
    accreted: () =>
      `This crust is only ${years(p.ageMyr)} old, far younger than the continent’s core: it grew ` +
      'onto the continent’s edge from island arcs and volcanic crust carried in on a sinking ' +
      'plate and welded on. Much of western North America was built up this way.',
    shelf: () =>
      `Continental crust under a shallow sea, ${depth} deep: the drowned edge of a continent. ` +
      'Rivers spread mud and sand over it, and it ends at a steep slope down to the deep ocean ' +
      'floor. When the sea falls, shelves become dry land, as the North Sea floor did in the ' +
      'last ice age.',
    abyssal: () =>
      `Ocean floor ${years(p.ageMyr)} old, ${depth} deep. It formed at a mid-ocean ridge and ` +
      `has been cooling, shrinking and sinking ever since as ${mine} carried it away: the older ` +
      'the floor, the deeper it lies, until it sinks back into the mantle at a trench.',
    'shield-volcano': () =>
      'This planet’s crust is one solid shell that doesn’t move, so a plume of magma keeps ' +
      'erupting at the same spot instead of being carried away. The lava piles up into a volcano ' +
      `${volcano} high, far bigger than a hotspot volcano on a moving plate: Olympus Mons on ` +
      'Mars is about 22 km. Earth’s nearest match is Mauna Loa.',
  }
  return { title: LANDFORM_TITLES[l.kind], text: texts[l.kind]() }
}

/** Where the main map goes for a look-alike: there, now, with its layers on. */
export function analogTarget(a: Analog): Target {
  return {
    view: { lat: a.lat, lon: a.lon, zoom: a.zoom },
    place: { lat: a.lat, lon: a.lon },
    year: nowYear(),
    timeMode: 'historical',
    activeLayers: a.layers,
  }
}
