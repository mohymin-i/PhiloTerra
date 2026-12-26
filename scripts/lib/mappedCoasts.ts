/**
 * Coasts that geologists and historians have mapped, where rivers and people
 * rather than the sea's level moved the shore: the Netherlands since 5500
 * BCE, ancient gulfs of the Mediterranean and the Persian Gulf since silted
 * up, and the Aral Sea. Written as the sea and the land that today's map
 * doesn't show, each with the years it is drawn for.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Feature, FeatureCollection, MultiPolygon, Polygon } from 'geojson'
import { mapshaper } from './mapshaper.ts'
import type { LakeShore } from './aralSea.ts'

/** The Dutch maps' files and the year each shows (astronomical). */
const DUTCH: [string, number][] = [
  ['5500vc', -5499],
  ['3850vc', -3849],
  ['2750vc', -2749],
  ['1500vc', -1499],
  ['500vc', -499],
  ['250vc', -249],
  ['100nc', 100],
  ['800nc', 800],
  ['1250nc', 1250],
  ['1500nc', 1500],
  ['1850nc', 1850],
]
const DUTCH_WATER = `/^(buitenwater|binnenwater|getijdenzone)$/.test(legenda)`
const DUTCH_ABROAD = `/^buiten(land)?$/.test(legenda)`

/** Land made in the Zuiderzee since 1850, by the year each polder ran dry: boxes [west, south, east, north]. */
const POLDERS: { box: number[]; dry: number }[] = [
  { box: [4.85, 52.7, 5.2, 53], dry: 1930 },
  { box: [5.55, 52.59, 6.1, 52.86], dry: 1942 },
  // East and South Flevoland meet along the Knardijk.
  { box: [5.42, 52.36, 5.95, 52.62], dry: 1957 },
  { box: [5.05, 52.2, 5.42, 52.45], dry: 1968 },
]
/** Other land won since 1850 (harbours, small polders) has no date in the maps. */
const REST_UNTIL = 1930

/**
 * The Ancient World Mapping Center's shapes: water that is land today, by
 * period. A gulf was silting up throughout, so before its first map it
 * reached at least as far, and that map is drawn from `from`.
 */
const ANCIENT: { file: string; box: number[]; from: number; to: number }[] = [
  // The Latmian Gulf, off Miletus, and the harbour of Ephesus.
  { file: 'archaic_2', box: [27.1, 37.4, 27.6, 38.1], from: -3999, to: -330 },
  { file: 'hellenistic_open_water', box: [27.1, 37.4, 27.6, 38.1], from: -330, to: 300 },
  // The Thermaic Gulf, up to Pella, and the mouth of the Achelous.
  { file: 'classical_open_water2', box: [21, 38.2, 23, 40.8], from: -3999, to: -330 },
  // The bay of Utica, west of Carthage.
  { file: 'hellenistic_open_water', box: [10, 36.6, 10.7, 37.3], from: -3999, to: 300 },
  { file: 'late_open_water', box: [10, 36.6, 10.7, 37.3], from: 300, to: 640 },
  // The head of the Persian Gulf, and the coast of Flanders.
  { file: 'late_open_water', box: [47, 29, 51, 31], from: -3999, to: 640 },
  { file: 'late_open_water', box: [1.5, 50.7, 3.37, 51.45], from: 300, to: 640 },
]

type Shape = Feature<Polygon | MultiPolygon>
const read = (file: string) => JSON.parse(readFileSync(file, 'utf8')) as FeatureCollection

export async function buildMappedCoasts(folder: string, out: string, aral: LakeShore[]) {
  const work = mkdtempSync(join(tmpdir(), 'coasts-'))
  try {
    const at = (name: string) => join(work, name)
    const features: Feature[] = []
    const add = (file: string, properties: Record<string, unknown>) => {
      // mapshaper writes bare geometries, or an empty collection where nothing is left.
      const data = JSON.parse(readFileSync(file, 'utf8')) as {
        features?: Shape[]
        geometries?: Shape['geometry'][]
      }
      const shapes = data.features?.map((f) => f.geometry) ?? data.geometries ?? []
      for (const geometry of shapes) {
        if (geometry) features.push({ type: 'Feature', properties, geometry })
      }
    }
    // Specks and slivers are where two maps draw the same shore a little differently.
    const tidy = [
      '-explode',
      '-filter-slivers',
      'min-area=2km2',
      '-filter-islands',
      'min-area=2km2',
    ]
    const save = (name: string) => [
      '-dissolve2',
      '-simplify',
      'interval=60',
      'keep-shapes',
      '-clean',
      '-o',
      at(name),
      'format=geojson',
      'precision=0.0005',
      'force',
    ]

    // Today's land and water as the same atlas maps them.
    await mapshaper(
      ...['-i', join(folder, 'netherlands/2000nc.json'), '-filter', `!${DUTCH_ABROAD}`],
      ...['-each', `water = ${DUTCH_WATER}`, '-dissolve2', 'water', '-o', at('today.json')],
      'format=geojson',
    )
    await mapshaper('-i', at('today.json'), '-filter', 'water', '-o', at('today-water.json'))
    await mapshaper('-i', at('today.json'), '-filter', '!water', '-o', at('today-land.json'))
    await mapshaper(
      ...['-i', at('today.json'), '-dissolve2', '-simplify', 'interval=1500', '-explode'],
      ...['-filter-slivers', 'min-area=500km2', '-o', at('outline.json'), 'precision=0.001'],
    )

    const limit = 4
    const queue = [...DUTCH]
    const drawDutch = async () => {
      for (let next = queue.shift(); next; next = queue.shift()) {
        const [name] = next
        const split = at(`${name}.json`)
        await mapshaper(
          ...['-i', join(folder, `netherlands/${name}.json`), '-filter', `!${DUTCH_ABROAD}`],
          ...['-each', `water = ${DUTCH_WATER}`, '-dissolve2', 'water', '-o', split],
          'format=geojson',
        )
        await Promise.all([
          mapshaper(
            ...['-i', split, '-filter', 'water', '-clip', at('today-land.json'), ...tidy],
            ...save(`${name}-sea.json`),
          ),
          mapshaper(
            ...['-i', split, '-filter', '!water', '-clip', at('today-water.json'), ...tidy],
            ...save(`${name}-land.json`),
          ),
        ])
      }
    }
    await Promise.all(Array.from({ length: limit }, drawDutch))
    for (const [i, [name, year]] of DUTCH.entries()) {
      // Each map stands for the time nearest to it; the first one from its own year.
      const from = i === 0 ? year : Math.round((DUTCH[i - 1][1] + year) / 2)
      const to = i === DUTCH.length - 1 ? REST_UNTIL : Math.round((year + DUTCH[i + 1][1]) / 2)
      add(at(`${name}-sea.json`), { kind: 'sea', map: 'netherlands', year, from, to })
      add(at(`${name}-land.json`), { kind: 'land', map: 'netherlands', year, from, to })
    }
    for (const { box, dry } of POLDERS) {
      const file = `polder-${dry}.json`
      await mapshaper(
        ...['-i', at('1850nc-sea.json'), '-clip', `bbox=${box.join()}`, '-explode'],
        ...['-filter-slivers', 'min-area=20km2', ...save(file)],
      )
      const kept = features.length
      add(at(file), { kind: 'sea', map: 'netherlands', year: 1850, from: REST_UNTIL, to: dry })
      if (features.length === kept) throw new Error(`No polder of ${dry} in the maps`)
    }

    for (const [i, { file, box, from, to }] of ANCIENT.entries()) {
      const name = `ancient-${i}.json`
      await mapshaper(
        ...['-i', join(folder, `awmc/${file}.shp`), '-clip', `bbox=${box.join()}`],
        ...save(name),
      )
      const kept = features.length
      add(at(name), { kind: 'sea', map: 'awmc', from, to })
      if (features.length === kept) throw new Error(`Nothing of ${file} in ${box.join()}`)
    }

    for (const { from, to, shape } of aral) {
      const name = `aral-${from}.json`
      writeFileSync(at(`raw-${name}`), JSON.stringify(shape))
      await mapshaper(
        ...['-i', at(`raw-${name}`), '-dissolve2', '-simplify', 'weighted', 'interval=2500'],
        ...['-clean', '-o', at(name), 'format=geojson', 'precision=0.001'],
      )
      add(at(name), { kind: 'sea', map: 'aral', from, to })
    }

    const outline = read(at('outline.json')) as unknown as {
      features?: Shape[]
      geometries?: Shape['geometry'][]
    }
    const netherlands = outline.features?.map((f) => f.geometry) ?? outline.geometries ?? []
    const json = JSON.stringify({ netherlands, features })
    writeFileSync(out, json)
    console.log(`${features.length} mapped shapes, ${(json.length / 1e6).toFixed(1)} MB`)
  } finally {
    rmSync(work, { recursive: true, force: true })
  }
}
