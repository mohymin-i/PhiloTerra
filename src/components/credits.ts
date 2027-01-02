/**
 * The projects PhiloTerra is built on, for Settings › About (keep in step
 * with README.md's "Data and credits"). Each panel also names its own source.
 */
export interface Credit {
  /** What PhiloTerra takes from them. */
  what: string
  sources: { name: string; url: string; note?: string }[]
}

export const CREDITS: Credit[] = [
  {
    what: 'Map',
    sources: [
      { name: 'OpenFreeMap', url: 'https://openfreemap.org' },
      { name: 'OpenMapTiles', url: 'https://openmaptiles.org' },
      {
        name: 'OpenStreetMap',
        url: 'https://www.openstreetmap.org/copyright',
        note: '© OpenStreetMap contributors',
      },
    ],
  },
  { what: 'Places', sources: [{ name: 'Photon by komoot', url: 'https://photon.komoot.io' }] },
  {
    what: 'Articles and photos',
    sources: [
      { name: 'Wikipedia', url: 'https://www.wikipedia.org' },
      { name: 'Wikimedia Commons', url: 'https://commons.wikimedia.org' },
      { name: 'Wikidata', url: 'https://www.wikidata.org', note: "finds each region's article" },
    ],
  },
  {
    what: 'People, events and countries',
    sources: [
      { name: 'Wikidata', url: 'https://www.wikidata.org', note: 'via QLever' },
      { name: 'World Bank', url: 'https://data.worldbank.org' },
      { name: 'Natural Earth', url: 'https://www.naturalearthdata.com', note: 'country outlines' },
    ],
  },
  {
    what: 'Historical borders',
    sources: [
      {
        name: 'Cliopatria',
        url: 'https://github.com/Seshat-Global-History-Databank/cliopatria',
        note: 'Seshat Global History Databank, CC BY 4.0; cleaned, with dates corrected',
      },
      { name: 'Natural Earth', url: 'https://www.naturalearthdata.com' },
    ],
  },
  {
    what: 'Stories',
    sources: [
      {
        name: 'SlaveVoyages',
        url: 'https://www.slavevoyages.org/assessment/estimates',
        note: 'estimates of the Atlantic slave trade',
      },
      { name: 'Natural Earth', url: 'https://www.naturalearthdata.com', note: 'US states' },
    ],
  },
  {
    what: 'Weather and climate',
    sources: [
      { name: 'Open-Meteo', url: 'https://open-meteo.com', note: 'CC BY 4.0' },
      { name: 'TerraClimate', url: 'https://www.climatologylab.org/terraclimate.html' },
    ],
  },
  {
    what: 'Stars and sky',
    sources: [
      { name: 'HYG', url: 'https://github.com/astronexus/HYG-Database', note: 'CC BY-SA 4.0' },
      { name: 'd3-celestial', url: 'https://github.com/ofrohn/d3-celestial' },
      { name: 'Astronomy Engine', url: 'https://github.com/cosinekitty/astronomy' },
      { name: 'NASA Black Marble via GIBS', url: 'https://earthdata.nasa.gov/gibs' },
      { name: 'CelesTrak', url: 'https://celestrak.org' },
      { name: 'NOAA SWPC', url: 'https://www.swpc.noaa.gov' },
    ],
  },
  {
    what: 'Earth',
    sources: [
      { name: 'USGS', url: 'https://earthquake.usgs.gov' },
      { name: 'Smithsonian Global Volcanism Program', url: 'https://volcano.si.edu' },
      { name: 'GEBCO', url: 'https://www.gebco.net' },
      { name: 'NOAA ETOPO', url: 'https://www.ncei.noaa.gov/products/etopo-global-relief-model' },
      {
        name: 'Copernicus DEM',
        url: 'https://open-meteo.com/en/docs/elevation-api',
        note: 'via Open-Meteo',
      },
      {
        name: 'Mapzen Terrain Tiles',
        url: 'https://registry.opendata.aws/terrain-tiles/',
        note: 'shaded relief, on AWS Open Data',
      },
      {
        name: 'Natural Earth',
        url: 'https://www.naturalearthdata.com',
        note: 'names of mountains, deserts and other landforms',
      },
    ],
  },
  { what: 'Wildlife', sources: [{ name: 'iNaturalist', url: 'https://www.inaturalist.org' }] },
  {
    what: 'Coastlines of other times',
    sources: [
      {
        name: 'De Groeve et al. 2022',
        url: 'https://doi.org/10.1111/geb.13573',
        note: 'sea level of the last 26,000 years, CC BY 4.0',
      },
      {
        name: 'PaleoMIST (Gowan et al. 2021)',
        url: 'https://doi.org/10.1594/PANGAEA.905800',
        note: 'ice sheets, and sea level to 80,000 years ago, CC BY 4.0',
      },
      {
        name: 'Spratt & Lisiecki 2016',
        url: 'https://doi.org/10.5194/cp-12-1079-2016',
        note: 'global sea level to 800,000 years ago',
      },
      {
        name: 'Miller et al. 2020',
        url: 'https://doi.org/10.1126/sciadv.aaz1346',
        note: 'global sea level before that',
      },
      { name: 'NOAA ETOPO 2022', url: 'https://doi.org/10.25921/fd45-gt74', note: 'heights' },
      {
        name: 'Rijksdienst voor het Cultureel Erfgoed',
        url: 'https://services.rce.geovoorziening.nl/paleogeografischekaarten/wms?request=GetCapabilities&service=WMS',
        note: 'palaeogeographic maps of the Netherlands, CC BY 4.0',
      },
      {
        name: 'Ancient World Mapping Center',
        url: 'https://github.com/AWMC/geodata',
        note: 'ancient gulfs, ODbL 1.0',
      },
    ],
  },
  {
    what: 'Early humans',
    sources: [
      {
        name: 'ROCEEH Out of Africa Database (ROAD)',
        url: 'https://doi.org/10.1371/journal.pone.0289513',
        note: 'Kandel et al. 2023, CC BY-SA 4.0; as is the selection of it made here',
      },
      {
        name: 'p3k14c',
        url: 'https://doi.org/10.1038/s41597-022-01118-7',
        note: 'radiocarbon dates, Bird et al. 2022, CC0',
      },
      {
        name: 'IntCal20, SHCal20 and Marine20',
        url: 'https://intcal.org',
        note: 'which turn radiocarbon ages into calendar years',
      },
      {
        name: 'Expansion of farming in western Eurasia',
        url: 'https://doi.org/10.5281/zenodo.25379054',
        note: 'Gronenborn, Horejs, Hoffmann, Börner & Ober (LEIZA/ÖAI) 2027.1, CC BY 4.0; traced from their map',
      },
    ],
  },
  {
    what: 'Deep time',
    sources: [
      {
        name: 'PALEOMAP PaleoDEMs',
        url: 'https://www.earthbyte.org/paleodem-resource-scotese-and-wright-2018/',
        note: 'Scotese & Wright 2018, CC BY 4.0',
      },
      {
        name: 'PALEOMAP plate model',
        url: 'https://github.com/GPlates/plate-model-repo',
        note: 'Scotese 2016',
      },
      {
        name: 'International Chronostratigraphic Chart',
        url: 'https://stratigraphy.org/chart',
        note: 'ICS v2024/12, for the geologic periods',
      },
    ],
  },
]
