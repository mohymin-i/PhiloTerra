/**
 * Builds public/data/earth/landforms.json: the names of the world's
 * mountain ranges, deserts, plateaus, plains, basins, valleys, deltas and
 * peninsulas, and of its notable peaks, depressions and passes, for the
 * map of the modern world. From Natural Earth's 1:10m physical labels
 * (public domain): each area becomes a curve down its length (or a point
 * inside it), so a range's name runs along the range; each name and link is
 * the English Wikipedia article of the area's Wikidata item, found through
 * the Wikidata Query Service.
 *
 * Natural Earth's English names and Wikidata links are wrong in places
 * (the Grampian Mountains called after one hill, Cruach nam Miseag; the
 * Apennines after the Ligurian Apennines; Punjab filed as a desert): `FIXES`
 * corrects those found, each with its reason, and the build stops if a fix
 * no longer matches a record or names an article that doesn't exist.
 * Records whose name shares no word with Natural Earth's own are printed,
 * to be checked by hand.
 *
 *   node scripts/build-landforms.ts   # a few seconds
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { MultiPolygon, Polygon, Position } from 'geojson'
import { partArea, polygonParts } from '../src/lib/polygons.ts'
import { fetchWithRetry } from './lib/fetchRetry.ts'
import { labelGeometry, type LabelGeometry } from './lib/labelLine.ts'

const NATURAL_EARTH =
  'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson'
const OUT = join(import.meta.dirname, '..', 'public', 'data', 'earth')
const USER_AGENT = 'PhiloTerra-dataset-build/0.1 (personal non-commercial project)'

/** Natural Earth's area classes kept, with how the app styles and names each. */
const AREA_CLASSES: Record<string, { kind: AreaKind; what: string }> = {
  'Range/mtn': { kind: 'mountains', what: 'Mountain range' },
  Desert: { kind: 'desert', what: 'Desert' },
  Plateau: { kind: 'upland', what: 'Plateau' },
  Plain: { kind: 'lowland', what: 'Plain' },
  Lowland: { kind: 'lowland', what: 'Lowland' },
  Basin: { kind: 'lowland', what: 'Basin' },
  Depression: { kind: 'lowland', what: 'Depression' },
  Tundra: { kind: 'lowland', what: 'Tundra' },
  Valley: { kind: 'valley', what: 'Valley' },
  Gorge: { kind: 'valley', what: 'Gorge' },
  Wetlands: { kind: 'wetland', what: 'Wetland' },
  Delta: { kind: 'wetland', what: 'Delta' },
  Peninsula: { kind: 'peninsula', what: 'Peninsula' },
  'Pen/cape': { kind: 'peninsula', what: 'Peninsula' },
  Isthmus: { kind: 'peninsula', what: 'Isthmus' },
}
/** And its point classes (unnamed spot heights, capes and polar stations are left out). */
const POINT_CLASSES: Record<string, { kind: PointKind; what: string }> = {
  mountain: { kind: 'peak', what: 'Mountain' },
  depression: { kind: 'depression', what: 'Depression' },
  pass: { kind: 'pass', what: 'Mountain pass' },
}

type AreaKind = 'mountains' | 'desert' | 'upland' | 'lowland' | 'valley' | 'wetland' | 'peninsula'
type PointKind = 'peak' | 'depression' | 'pass'

interface Fix {
  /** Natural Earth's NAME, and its MIN_LABEL where two records share a name. */
  match: string
  min?: number
  drop?: true
  name?: string
  /** The English Wikipedia article, or null for none. */
  wiki?: string | null
  /** A different Natural Earth class, for a record filed under the wrong one. */
  cls?: string
  what?: string
  elevation?: number
  why: string
}

const FIXES: Fix[] = [
  // Names and links pointing at the wrong thing.
  {
    match: 'Grampian Mts.',
    name: 'Grampian Mountains',
    wiki: 'Grampian Mountains',
    why: 'linked to one hill in them, Cruach nam Miseag',
  },
  {
    match: 'APPENNINI',
    name: 'Apennines',
    wiki: 'Apennine Mountains',
    why: 'linked to the Ligurian Apennines, their northern end',
  },
  {
    match: 'AHAGGAR MTS.',
    name: 'Hoggar Mountains',
    wiki: 'Hoggar Mountains',
    why: 'its English name cut short to "Ahag"',
  },
  {
    match: 'COLUMBIA MTS.',
    name: 'Columbia Mountains',
    wiki: 'Columbia Mountains',
    why: 'linked to one peak, Columbia Kootenay Mountain',
  },
  {
    match: 'CRYSTAL MOUNTAINS',
    name: 'Crystal Mountains',
    wiki: 'Crystal Mountains (Africa)',
    why: 'linked to Crystal Mountain in Egypt; this is the range from Gabon to Angola',
  },
  {
    match: 'Inyanga Mts.',
    name: 'Eastern Highlands',
    wiki: 'Eastern Highlands',
    why: 'linked to its highest peak, Mount Nyangani',
  },
  {
    match: 'CORD. OCCIDENTAL',
    name: 'Cordillera Occidental',
    wiki: 'Cordillera Occidental (Colombia)',
    why: "linked to Peru's range of that name; this one is Colombia's",
  },
  {
    match: 'CORD. CENTRAL',
    min: 4,
    name: 'Cordillera Central',
    wiki: 'Cordillera Central (Peru)',
    why: 'named and linked as the Cordillera Blanca, a smaller range within it',
  },
  {
    match: 'CORD. CENTRAL',
    min: 5,
    name: 'Cordillera Central',
    wiki: 'Cordillera Central (Colombia)',
    why: "named and linked as Peru's Cordillera Blanca",
  },
  {
    match: 'Baltic Plains',
    wiki: null,
    why: 'linked to the North Estonian coastal plain, a small part of them',
  },
  {
    match: 'Jabal al Uwaynt',
    name: 'Gabal El Uweinat',
    wiki: 'Gabal El Uweinat',
    why: 'linked to Jabal Arkanu, its neighbour 25 km away',
  },
  { match: 'Pic Bette', wiki: null, why: 'linked to Bikku Bitti, a different peak' },
  { match: 'Kuh-e Hezar', wiki: null, why: 'linked to Hazaran, a different peak' },
  { match: 'Jabal Yibir', wiki: null, why: 'linked to Jebel Al Mebrah, a different peak' },
  // Filed under the wrong class.
  { match: 'PUNJAB', cls: 'Plain', why: 'a fertile river plain filed as a desert' },
  { match: 'Hardanger-vidda', cls: 'Plateau', why: 'a plateau filed as a range' },
  { match: 'Jabal Nafüsah', cls: 'Range/mtn', why: 'the Nafusa Mountains, filed as a plain' },
  { match: 'Jabal as Sawdä’', cls: 'Range/mtn', why: 'volcanic hills filed as a desert' },
  { match: 'Tassili oua-n-Ahaggar', cls: 'Plateau', why: 'a sandstone plateau filed as a desert' },
  { match: 'Tassili-n-Ajjer', cls: 'Plateau', why: 'a sandstone plateau filed as a desert' },
  { match: 'Makgadikgadi Pan', what: 'Salt pan', why: 'a salt pan, more exactly than a desert' },
  { match: 'Etosha Pan', what: 'Salt pan', why: 'a salt pan, more exactly than a desert' },
  { match: 'Salar de Uyuni', what: 'Salt flat', why: 'a salt flat, more exactly than a desert' },
  // Not landforms of these classes at all.
  { match: 'Calabria', drop: true, why: 'a region, filed as a range' },
  { match: 'Vatnajökull', drop: true, why: 'a glacier, filed as a range' },
  { match: 'Big Bend', drop: true, why: 'a region of Texas, filed as a desert' },
  { match: 'CAATINGAS', drop: true, why: 'dry scrub forest, filed as a desert' },
  { match: 'CANADIAN SHIELD', drop: true, why: 'a region of ancient rock, filed as tundra' },
  { match: 'S. do Piaui', drop: true, why: 'linked to a national park; no range of this name' },
  { match: 'Datu Pen.', drop: true, why: 'linked to a different peninsula' },
  // Newer measurements.
  { match: 'Mount Everest', elevation: 8849, why: 'measured by China and Nepal together in 2020' },
  { match: 'Denali', elevation: 6190, why: 'measured by the USGS in 2015' },
]

interface AreaRecord {
  FEATURECLA: string
  NAME: string
  NAME_EN: string
  MIN_LABEL: number
  WIKIDATAID: string | null
}
interface PointRecord {
  featurecla: string
  name: string | null
  elevation: number
  min_zoom: number
  wikidataid: string | null
  lat_y: number
  long_x: number
}

async function naturalEarth<P>(file: string) {
  const res = await fetchWithRetry(`${NATURAL_EARTH}/${file}.geojson`)
  return (await res.json()) as {
    features: { properties: P; geometry: Polygon | MultiPolygon | null }[]
  }
}

/** English Wikipedia article titles of Wikidata items, by item. */
async function wikipediaTitles(ids: string[]): Promise<Map<string, string>> {
  const sparql = `SELECT ?item ?article WHERE {
  VALUES ?item { ${ids.map((id) => `wd:${id}`).join(' ')} }
  ?article schema:about ?item ; schema:isPartOf <https://en.wikipedia.org/> .
}`
  const res = await fetchWithRetry(
    'https://query.wikidata.org/sparql',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/sparql-results+json',
        'User-Agent': USER_AGENT,
      },
      body: new URLSearchParams({ query: sparql }),
    },
    { delayMs: 10_000 },
  )
  const json = (await res.json()) as {
    results: { bindings: { item: { value: string }; article: { value: string } }[] }
  }
  return new Map(
    json.results.bindings.map((b) => [
      b.item.value.split('/').pop()!,
      decodeURIComponent(b.article.value.split('/wiki/')[1]).replace(/_/g, ' '),
    ]),
  )
}

/** Stops the build if any of these articles is missing, redirected or a disambiguation page. */
async function checkArticles(titles: string[]): Promise<void> {
  const url = new URL('https://en.wikipedia.org/w/api.php')
  url.search = new URLSearchParams({
    action: 'query',
    format: 'json',
    formatversion: '2',
    prop: 'pageprops',
    ppprop: 'disambiguation',
    redirects: '1',
    titles: titles.join('|'),
  }).toString()
  const res = await fetchWithRetry(url.toString(), { headers: { 'User-Agent': USER_AGENT } })
  const json = (await res.json()) as {
    query: {
      pages: { title: string; missing?: true; pageprops?: object }[]
      redirects?: { from: string; to: string }[]
    }
  }
  const problems = [
    ...(json.query.redirects ?? []).map((r) => `${r.from} redirects to ${r.to}`),
    ...json.query.pages
      .filter((p) => p.missing || p.pageprops)
      .map((p) => `${p.title} is ${p.missing ? 'missing' : 'a disambiguation page'}`),
  ]
  if (problems.length) throw new Error(`FIXES name bad articles: ${problems.join('; ')}`)
}

/** "Mount Ida (Crete)" → "Mount Ida". */
const nameOf = (title: string) => title.replace(/ \([^)]*\)$/, '')

/** Whether two names share a word (past the generic ones), for the list to check by hand. */
function alike(a: string, b: string): boolean {
  const generic =
    /^(mts?|mountains?|range|ra|desert|plains?|plateau|plat|basin|the|de|del|of|la|el|al|and|hills|lowland|valley|delta|pen|peninsula|highlands|sierra|serra|s|cordillera|cord|mount|gora|cerro|nevado|pico|jabal|jebel|kuh|e)$/
  const words = (s: string) =>
    s
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .split(/[^a-z]+/)
      .filter((w) => w.length > 2 && !generic.test(w))
  const x = words(a)
  const y = words(b)
  return !x.length || !y.length || x.some((p) => y.some((q) => p.slice(0, 4) === q.slice(0, 4)))
}

const used = new Set<Fix>()
function fixFor(name: string, min: number): Fix | undefined {
  const found = FIXES.filter((f) => f.match === name && (f.min === undefined || f.min === min))
  if (found.length > 1) throw new Error(`Several fixes match ${name}`)
  if (found[0]) used.add(found[0])
  return found[0]
}

const [areas, points] = await Promise.all([
  naturalEarth<AreaRecord>('ne_10m_geography_regions_polys'),
  naturalEarth<PointRecord>('ne_10m_geography_regions_elevation_points'),
])
const ids = new Set<string>()
for (const f of areas.features) if (f.properties.WIKIDATAID) ids.add(f.properties.WIKIDATAID)
for (const f of points.features) if (f.properties.wikidataid) ids.add(f.properties.wikidataid)
const titles = await wikipediaTitles([...ids])
const fixedArticles = FIXES.flatMap((f) => (f.wiki ? [f.wiki] : []))
await checkArticles(fixedArticles)

interface Out {
  type: 'Feature'
  geometry: LabelGeometry
  properties: {
    name: string
    kind: AreaKind | PointKind
    what: string
    minzoom: number
    wiki?: string
    elevation?: number
  }
}
const features: Out[] = []
const toCheck: string[] = []

for (const f of areas.features) {
  const p = f.properties
  const fix = fixFor(p.NAME, p.MIN_LABEL)
  const cls = AREA_CLASSES[fix?.cls ?? p.FEATURECLA]
  if (!cls || fix?.drop) continue
  if (!f.geometry) throw new Error(`${p.NAME} has no shape`)
  const wiki = fix?.wiki !== undefined ? fix.wiki : p.WIKIDATAID ? titles.get(p.WIKIDATAID) : null
  const name = fix?.name ?? (wiki ? nameOf(wiki) : p.NAME_EN)
  if (!fix && !alike(p.NAME, name)) toCheck.push(`${p.NAME} → ${name}`)
  // Named once, on its largest part.
  const largest = polygonParts(f.geometry).reduce((a, b) => (partArea(b) > partArea(a) ? b : a))
  features.push({
    type: 'Feature',
    geometry: labelGeometry(largest as Position[][]),
    properties: {
      name,
      kind: cls.kind,
      what: fix?.what ?? cls.what,
      minzoom: p.MIN_LABEL,
      ...(wiki ? { wiki } : {}),
    },
  })
}

for (const f of points.features) {
  const p = f.properties
  const cls = POINT_CLASSES[p.featurecla]
  if (!cls || !p.name) continue
  const fix = fixFor(p.name, p.min_zoom)
  if (fix?.drop) continue
  const wiki = fix?.wiki !== undefined ? fix.wiki : p.wikidataid ? titles.get(p.wikidataid) : null
  const name = fix?.name ?? (wiki ? nameOf(wiki) : p.name)
  if (!fix && !alike(p.name, name)) toCheck.push(`${p.name} → ${name}`)
  features.push({
    type: 'Feature',
    geometry: {
      type: 'Point',
      coordinates: [Math.round(p.long_x * 1000) / 1000, Math.round(p.lat_y * 1000) / 1000],
    },
    properties: {
      name,
      kind: cls.kind,
      what: cls.what,
      minzoom: p.min_zoom,
      elevation: fix?.elevation ?? p.elevation,
      ...(wiki ? { wiki } : {}),
    },
  })
}

const unused = FIXES.filter((f) => !used.has(f))
if (unused.length) {
  throw new Error(`Fixes that match no record: ${unused.map((f) => f.match).join(', ')}`)
}
// Big names first, so MapLibre places them before the small ones crowd them out.
features.sort((a, b) => a.properties.minzoom - b.properties.minzoom)
await mkdir(OUT, { recursive: true })
await writeFile(
  join(OUT, 'landforms.json'),
  JSON.stringify({ type: 'FeatureCollection', features }),
)
const lines = features.filter((f) => f.geometry.type === 'LineString').length
console.log(
  `landforms: ${features.length} (${lines} named along their length), ${features.filter((f) => f.properties.wiki).length} with articles`,
)
if (toCheck.length)
  console.log(`names unlike Natural Earth's, to check:\n  ${toCheck.join('\n  ')}`)
