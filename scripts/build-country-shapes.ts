/**
 * Builds public/data/culture/country-shapes.json: each country's outline,
 * from Natural Earth's 1:50m admin-0 countries (public domain), as TopoJSON
 * with its ISO 3166-1 alpha-2 code. The app looks a point up in it only
 * where no mapped place lies within reach of the geocoder (the middle of the
 * Sahara, Greenland's ice), so the outlines are the de facto borders Natural
 * Earth draws, accurate to a few kilometres.
 *
 * Left out: Antarctica, which no country holds, and the areas Natural Earth
 * gives no ISO code (Northern Cyprus, Somaliland, the Siachen Glacier and
 * other disputed land), where saying "no country" is the honest answer.
 *
 *   node scripts/build-country-shapes.ts   # a few seconds
 */
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fetchWithRetry } from './lib/fetchRetry.ts'
import { mapshaper } from './lib/mapshaper.ts'

const SOURCE =
  'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_50m_admin_0_countries.geojson'
const OUT = join(import.meta.dirname, '..', 'public', 'data', 'culture')
/**
 * TopoJSON grid: about 400 m across the world, well inside the 1:50m
 * outlines' own accuracy (their points lie a kilometre or so apart).
 */
const QUANTIZATION = '100000'

const work = await mkdtemp(join(tmpdir(), 'philoterra-countries-'))
try {
  const source = (await (await fetchWithRetry(SOURCE)).json()) as {
    features: { properties: { ISO_A2_EH: string } }[]
  }
  // ISO_A2 is -99 for France and Norway; ISO_A2_EH ("except here") has their codes.
  // A country can have several outlines (Australia's Indian Ocean territories carry its code).
  const features = source.features
    .filter((f) => /^[A-Z]{2}$/.test(f.properties.ISO_A2_EH) && f.properties.ISO_A2_EH !== 'AQ')
    .map((f) => ({ ...f, properties: { ISO: f.properties.ISO_A2_EH } }))
  await writeFile(
    join(work, 'countries.json'),
    JSON.stringify({ type: 'FeatureCollection', features }),
  )
  await mapshaper(
    '-i', join(work, 'countries.json'),
    '-rename-layers', 'countries',
    '-o', join(work, 'shapes.json'), 'format=topojson', `quantization=${QUANTIZATION}`,
  ) // prettier-ignore
  await mkdir(OUT, { recursive: true })
  await writeFile(join(OUT, 'country-shapes.json'), await readFile(join(work, 'shapes.json')))
  console.log(
    `country shapes: ${features.length} (left out: ${source.features.length - features.length})`,
  )
} finally {
  await rm(work, { recursive: true, force: true })
}
