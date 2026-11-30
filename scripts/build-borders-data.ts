/**
 * Builds the self-hosted historical borders, public/data/borders/<snapshot>.json,
 * from the historical-basemaps project (github.com/aourednik/historical-basemaps).
 * Its maps are GPL-3.0, and so are these files derived from them.
 *
 * The source maps overlap a lot (in 1492 a third of the mapped land is
 * claimed by two or more polities), split some polities into pieces, and
 * leave hair-thin slivers and doubled lines where neighbours were drawn
 * separately. Drawn as they are, that's a muddle of mixed tints and crossing
 * outlines. Each snapshot is cleaned into a mosaic:
 *  1. mapshaper gives each overlap to the smaller polity (the larger keeps
 *     the rest, so almost none disappear) and merges each polity's pieces;
 *  2. slivers are cut off at their necks and dropped (scripts/lib/mosaic.ts),
 *     and mapshaper fills the cracks they leave from the neighbours;
 *  3. each polity gets its label point and a tint no neighbour shares;
 *  4. written as TopoJSON, which stores each shared border once: the app
 *     draws it once, and the files are about a third the size of the source.
 *
 *   node scripts/build-borders-data.ts             # every snapshot (a few minutes)
 *   node scripts/build-borders-data.ts 1492 1914   # just these
 *
 * mapshaper runs through npx at a pinned version, so the app doesn't depend on it.
 */
import { spawnSync } from 'node:child_process'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { BORDER_SNAPSHOTS } from '../src/data/borderSnapshots.ts'
import { fetchWithRetry } from './lib/fetchRetry.ts'
import { annotate, dropSlivers, type Polities } from './lib/mosaic.ts'

// GitHub's raw files: jsDelivr refuses this repository (over its 50 MB package limit).
const SOURCE = 'https://raw.githubusercontent.com/aourednik/historical-basemaps/master/geojson'
const OUT = join(import.meta.dirname, '..', 'public', 'data', 'borders')
const MAPSHAPER = 'mapshaper@0.8.14'
/** TopoJSON grid: a millionth of the world's width, about 40 m. */
const QUANTIZATION = '1000000'

function mapshaper(...args: string[]): void {
  const run = spawnSync('npx', ['--yes', MAPSHAPER, '-quiet', ...args], {
    encoding: 'utf8',
    shell: process.platform === 'win32',
  })
  if (run.status !== 0) {
    throw new Error(`mapshaper ${args.join(' ')} failed: ${run.stderr || run.error}`)
  }
}

async function readPolities(file: string): Promise<Polities> {
  return JSON.parse(await readFile(file, 'utf8')) as Polities
}

async function build(snapshot: string): Promise<void> {
  const dir = await mkdtemp(join(tmpdir(), 'philoterra-borders-'))
  try {
    const source = join(dir, 'source.geojson')
    const res = await fetchWithRetry(`${SOURCE}/world_${snapshot}.geojson`)
    await writeFile(source, await res.text())
    const sourceNames = new Set(
      (await readPolities(source)).features.flatMap((f) =>
        f.properties?.NAME ? [f.properties.NAME] : [],
      ),
    )

    // 1. Overlaps to the smaller polity; one feature per polity (unclaimed land, NAME null, too).
    const merged = join(dir, 'merged.json')
    mapshaper(
      '-i', source,
      '-clean', 'overlap-rule=min-area',
      '-dissolve', 'NAME', 'copy-fields=SUBJECTO,PARTOF,BORDERPRECISION',
      '-o', merged, 'format=geojson',
    ) // prettier-ignore

    // 2. Slivers out; their cracks filled from the neighbours (also where they open to the sea).
    const trimmed = dropSlivers(await readPolities(merged))
    const trimmedFile = join(dir, 'trimmed.json')
    await writeFile(trimmedFile, JSON.stringify(trimmed.polities))
    const mosaic = join(dir, 'mosaic.json')
    mapshaper(
      '-i', trimmedFile,
      '-clean', 'overlap-rule=min-area', 'close-outer-gaps',
      '-o', mosaic, 'format=geojson',
    ) // prettier-ignore

    // 3. Labels and tints.
    const polities = await readPolities(mosaic)
    annotate(polities)
    const annotated = join(dir, 'annotated.json')
    await writeFile(annotated, JSON.stringify(polities))

    // 4. TopoJSON.
    const out = join(OUT, `${snapshot}.json`)
    mapshaper(
      '-i', annotated, 'name=polities',
      '-o', out, 'format=topojson', `quantization=${QUANTIZATION}`, 'fix-geometry',
    ) // prettier-ignore

    const kept = new Set(
      polities.features.flatMap((f) => (f.properties.NAME ? [f.properties.NAME] : [])),
    )
    const gone = [...sourceNames].filter((n) => !kept.has(n))
    console.log(
      `${snapshot}: ${kept.size} of ${sourceNames.size} polities, ${trimmed.dropped} slivers dropped` +
        (gone.length ? `; covered entirely by others: ${gone.join(', ')}` : ''),
    )
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

const requested = process.argv.slice(2)
const unknown = requested.filter((s) => !BORDER_SNAPSHOTS.includes(s))
if (unknown.length) throw new Error(`Unknown snapshots: ${unknown.join(', ')}`)
if (!requested.length) await rm(OUT, { recursive: true, force: true })
await mkdir(OUT, { recursive: true })
for (const snapshot of requested.length ? requested : BORDER_SNAPSHOTS) await build(snapshot)
await writeFile(
  join(OUT, 'SOURCES.txt'),
  'Derived from historical-basemaps by Andre Ourednik and contributors\n' +
    '(https://github.com/aourednik/historical-basemaps), GPL-3.0.\n' +
    'Changes (scripts/build-borders-data.ts): overlaps given to the smaller polity, each\n' +
    "polity's pieces merged, slivers removed and their cracks filled, label points and\n" +
    'neighbour-aware tints added, converted to TopoJSON.\n',
)
