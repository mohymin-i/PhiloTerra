/**
 * Curated place-and-moment highlights for "Explore". Years are astronomical
 * (0 = 1 BCE) with the fraction giving the date; 'now' means the present.
 * Dates are Gregorian, like everywhere in the app: events that historians
 * date in the Julian calendar are entered that way and converted.
 */
import {
  fromJulianCalendar,
  gregorianYear,
  HISTORICAL_MIN_YEAR,
  maToYear,
  nowYear,
} from '../time/time'
import type { Target } from '../state/store'

export interface Destination {
  id: string
  title: string
  blurb: string
  lat: number
  lon: number
  zoom: number
  /** Astronomical decimal year, or 'now'. */
  when: number | 'now'
  layers: string[]
}

export const DESTINATIONS: Destination[] = [
  {
    id: 'ides-of-march',
    title: 'The Ides of March, Rome',
    blurb:
      'On 13 March 44 BCE (the Ides, 15 March, in the Roman calendar) Caesar is assassinated in the hall beside Pompey’s theatre where the Senate is meeting.',
    lat: 41.8955,
    lon: 12.4767,
    zoom: 13,
    when: fromJulianCalendar(-43, 3, 15, 10),
    layers: ['people', 'events', 'borders', 'sky'],
  },
  {
    id: 'giza',
    title: 'The Great Pyramid rises',
    blurb:
      'Khufu’s reign is ending, around 2560 BCE. The pyramid’s sides face true north, probably lined up by the stars.',
    lat: 29.9792,
    lon: 31.1342,
    zoom: 13,
    when: gregorianYear(-2559, 6, 21, 21),
    layers: ['borders', 'sky', 'events', 'wikipedia'],
  },
  {
    id: 'parthenon',
    title: 'Athens finishes the Parthenon',
    blurb: 'The Acropolis in 432 BCE, at the height of classical Athens.',
    lat: 37.9715,
    lon: 23.7267,
    zoom: 13,
    when: gregorianYear(-431, 7, 1),
    layers: ['people', 'events', 'borders', 'wikipedia'],
  },
  {
    id: 'pompeii',
    title: 'Vesuvius buries Pompeii',
    blurb:
      'Vesuvius erupts in 79 CE, on 24 August by tradition, though some scholars argue for that autumn.',
    lat: 40.7489,
    lon: 14.4848,
    zoom: 11,
    when: fromJulianCalendar(79, 8, 24, 12),
    layers: ['volcanoes', 'events', 'people', 'borders'],
  },
  {
    id: 'angkor',
    title: 'Angkor Wat at its peak',
    blurb: 'The great temple of the Khmer capital is newly finished, around 1150.',
    lat: 13.4125,
    lon: 103.867,
    zoom: 12,
    when: gregorianYear(1150, 1, 1),
    layers: ['borders', 'events', 'sky', 'wikipedia'],
  },
  {
    id: 'timbuktu',
    title: 'Timbuktu under Mansa Musa',
    blurb:
      'In 1327 the ruler of Mali is back from his pilgrimage to Mecca, and the Djinguereber Mosque goes up.',
    lat: 16.7666,
    lon: -3.0026,
    zoom: 11,
    when: gregorianYear(1327, 1, 1),
    layers: ['borders', 'people', 'events', 'wikipedia'],
  },
  {
    id: 'forbidden-city',
    title: 'The Forbidden City opens',
    blurb:
      'On New Year’s Day 1421, with its palace finished, Beijing becomes the capital of the Ming.',
    lat: 39.9163,
    lon: 116.3972,
    zoom: 13,
    when: fromJulianCalendar(1421, 2, 2, 4),
    layers: ['borders', 'events', 'wikipedia'],
  },
  {
    id: 'machu-picchu',
    title: 'Machu Picchu, Inca estate',
    blurb: 'The Inca build an estate high in the Andes around 1450, under the southern sky.',
    lat: -13.1631,
    lon: -72.545,
    zoom: 13,
    when: gregorianYear(1450, 6, 21, 3),
    layers: ['borders', 'sky', 'events', 'sealevel'],
  },
  {
    id: 'constantinople',
    title: 'The fall of Constantinople',
    blurb:
      'On 7 June 1453 (29 May in the Julian calendar) the Ottomans capture the city, and the Byzantine Empire ends. About 4,000 people are killed, and many of the survivors are enslaved.',
    lat: 41.0086,
    lon: 28.9802,
    zoom: 12,
    when: fromJulianCalendar(1453, 5, 29, 6),
    layers: ['borders', 'events', 'people'],
  },
  {
    id: 'krakatoa',
    title: 'Krakatoa explodes',
    blurb:
      'On 27 August 1883 the eruption and the tsunamis it causes kill more than 36,000 people.',
    lat: -6.102,
    lon: 105.423,
    zoom: 9,
    when: gregorianYear(1883, 8, 27, 3),
    layers: ['volcanoes', 'events', 'bathymetry'],
  },
  {
    id: 'sf-1906',
    title: 'The 1906 San Francisco earthquake',
    blurb:
      'On 18 April 1906 a magnitude 7.9 earthquake and the fires that follow kill about 3,000 people.',
    lat: 37.77,
    lon: -122.42,
    zoom: 9,
    when: gregorianYear(1906, 4, 18, 13, 12),
    layers: ['earthquakes', 'events', 'people', 'wikipedia'],
  },
  {
    id: 'tunguska',
    title: 'The Tunguska event',
    blurb: 'On 30 June 1908 an airburst flattens over 2,000 km² of Siberian forest.',
    lat: 60.886,
    lon: 101.894,
    zoom: 7,
    when: gregorianYear(1908, 6, 30, 0, 14),
    layers: ['events', 'sky', 'daynight'],
  },
  {
    id: 'everest-1953',
    title: 'First ascent of Everest',
    blurb: 'On 29 May 1953 Tenzing Norgay and Edmund Hillary reach the summit.',
    lat: 27.9881,
    lon: 86.925,
    zoom: 11,
    when: gregorianYear(1953, 5, 29, 6),
    layers: ['weather', 'sealevel', 'people', 'wikipedia'],
  },
  {
    id: 'apollo-11',
    title: 'Apollo 11 lifts off',
    blurb: 'See the weather at Kennedy Space Center on the morning of 16 July 1969.',
    lat: 28.6084,
    lon: -80.6043,
    zoom: 11,
    when: gregorianYear(1969, 7, 16, 13, 32),
    layers: ['weather', 'events', 'sky', 'wikipedia'],
  },
  {
    id: 'eclipse-2024',
    title: 'Total eclipse over Dallas',
    blurb: 'On 8 April 2024 totality crosses North America.',
    lat: 32.78,
    lon: -96.8,
    zoom: 8,
    when: gregorianYear(2024, 4, 8, 18, 42),
    layers: ['sky', 'daynight', 'weather'],
  },
  {
    id: 'doggerland',
    title: 'Doggerland',
    blurb: 'Around 8000 BCE the southern North Sea was dry land, home to hunters.',
    lat: 54.5,
    lon: 2.5,
    zoom: 5,
    when: gregorianYear(-7999, 6, 1), // astronomical year −7999 = 8000 BCE
    layers: ['prehistory', 'sealevel', 'bathymetry'],
  },
  {
    id: 'aurora',
    title: 'Aurora over Tromsø',
    blurb: 'See tonight’s northern lights forecast and the sky above Tromsø.',
    lat: 69.65,
    lon: 18.96,
    zoom: 6,
    when: 'now',
    layers: ['aurora', 'sky', 'weather', 'daynight'],
  },
  {
    id: 'mauna-kea',
    title: 'Under the stars on Mauna Kea',
    blurb: 'Tonight’s sky from one of the darkest, clearest sites on Earth.',
    lat: 19.8207,
    lon: -155.468,
    zoom: 9,
    when: 'now',
    layers: ['sky', 'nightlights', 'weather'],
  },
  {
    id: 'reef',
    title: 'Life on the Great Barrier Reef',
    blurb: 'See the wildlife people have recorded around the reef, and the shape of the seafloor.',
    lat: -16.92,
    lon: 145.77,
    zoom: 7,
    when: 'now',
    layers: ['species', 'bathymetry', 'weather'],
  },
  {
    id: 'chicxulub',
    title: 'The day the dinosaurs died',
    blurb: '66 million years ago, an asteroid strikes what is now Mexico.',
    lat: 21.4,
    lon: -89.5,
    zoom: 2,
    when: maToYear(66),
    layers: ['deeptime'],
  },
  {
    id: 'seaway',
    title: 'A sea across North America',
    blurb:
      '92 million years ago, the Western Interior Seaway splits North America from the Gulf of Mexico to the Arctic; Kansas lies under it.',
    lat: 38.5,
    lon: -98.5,
    zoom: 2.2,
    when: maToYear(92),
    layers: ['deeptime'],
  },
  {
    id: 'pangaea',
    title: 'Pangaea',
    blurb:
      '250 million years ago, just after the greatest mass extinction, almost all the land is one supercontinent.',
    lat: 41.9,
    lon: 12.5,
    zoom: 1.4,
    when: maToYear(250),
    layers: ['deeptime'],
  },
]

export function destinationTarget(d: Destination): Target {
  const year = d.when === 'now' ? nowYear() : d.when
  return {
    view: { lat: d.lat, lon: d.lon, zoom: d.zoom },
    place: { lat: d.lat, lon: d.lon },
    year,
    activeLayers: d.layers,
  }
}

const isIn = (from: number, to: number) => (d: Destination) =>
  d.when !== 'now' && d.when >= from && d.when < to

/** The highlights by when they are, as the Explore menu groups them. */
export const HIGHLIGHTS = [
  { name: 'The ancient world', has: isIn(HISTORICAL_MIN_YEAR, 500) },
  { name: '500 to 1500', has: isIn(500, 1500) },
  { name: 'Since 1500', has: isIn(1500, Infinity) },
  { name: 'Before history', has: isIn(-Infinity, HISTORICAL_MIN_YEAR) },
  { name: 'Today', has: (d: Destination) => d.when === 'now' },
].map(({ name, has }) => ({ name, destinations: DESTINATIONS.filter(has) }))
