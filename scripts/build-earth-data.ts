/**
 * Builds self-hosted Earth datasets under public/data/earth/:
 *
 *  - volcanoes.json: Holocene volcanoes from the Smithsonian Global
 *    Volcanism Program (VOTW), each with its confirmed eruptions, so the
 *    app can say which were erupting, or had erupted, by the year shown.
 *    Their web service doesn't allow browser (CORS) requests, so we keep a
 *    snapshot. Please cite: Global Volcanism Program, Smithsonian Institution.
 *  - elevation.bin: a 0.25° global elevation/depth grid (Int16, metres,
 *    row 0 = 90°N, 1441 columns from 180°W) sampled from NOAA ETOPO1 (public
 *    domain) via ERDDAP. Used for sea depth, which no free point API offers.
 *
 *   node scripts/build-earth-data.ts
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fetchWithRetry } from './lib/fetchRetry.ts'

const OUT = join(import.meta.dirname, '..', 'public', 'data', 'earth')
const GVP_WFS =
  'https://webservices.volcano.si.edu/geoserver/GVP-VOTW/ows?service=WFS&version=2.0.0&request=GetFeature&outputFormat=application/json'
const GVP = `${GVP_WFS}&typeName=GVP-VOTW:Smithsonian_VOTW_Holocene_Volcanoes`
const ERUPTION_FIELDS = [
  'Volcano_Number',
  'Activity_Type',
  'StartDateYear',
  'StartDateYearModifier',
  'StartDateYearUncertainty',
  'EndDateYear',
]
const GVP_ERUPTIONS = `${GVP_WFS}&typeName=GVP-VOTW:Smithsonian_VOTW_Holocene_Eruptions&propertyName=${ERUPTION_FIELDS.join(',')}`
const ETOPO =
  'https://coastwatch.pfeg.noaa.gov/erddap/griddap/etopo180.csv?altitude%5B(-90):15:(90)%5D%5B(-180):15:(180)%5D'

const get = async (url: string) => (await fetchWithRetry(url)).text()

/** GVP years: negative = BCE with no year zero; convert to astronomical years. */
function astronomical(y: unknown): number | null {
  if (typeof y !== 'number' || !Number.isFinite(y)) return null
  return y < 0 ? y + 1 : y
}

/** Longest summary kept, in characters, to keep the file small. */
const SUMMARY_MAX = 400

/** Abbreviations the GVP's summaries use, whose full stop doesn't end a sentence. */
const ABBREVIATION = /\b(?:Mt|Mts|St|Ste|Pk|Is|ca|c|approx|e\.g|i\.e|vs|No|Fig)\.$/

/**
 * The summary's first two sentences, or as many whole sentences as fit; a
 * first sentence too long by itself is cut at a word and ends in "…".
 * Null when the GVP has none.
 */
function shortSummary(text: unknown): string | null {
  if (typeof text !== 'string' || !text.trim()) return null
  const sentences: string[] = []
  for (const piece of text.trim().split(/(?<=[.!?])\s+/)) {
    if (sentences.length && ABBREVIATION.test(sentences.at(-1)!))
      sentences.push(`${sentences.pop()} ${piece}`)
    else sentences.push(piece)
  }
  let kept = ''
  for (const s of sentences.slice(0, 2)) {
    const next = kept ? `${kept} ${s}` : s
    if (next.length > SUMMARY_MAX) break
    kept = next
  }
  if (kept) return kept
  const cut = sentences[0].slice(0, SUMMARY_MAX)
  return `${cut.slice(0, cut.lastIndexOf(' ')).replace(/[\s,;:]+$/, '')}…`
}

interface VolcanoFeature {
  geometry: { coordinates: [number, number] } | null
  properties: Record<string, unknown>
}

await mkdir(OUT, { recursive: true })

/** A text field, or null where the GVP leaves it empty (never a stand-in). */
function text(p: Record<string, unknown>, key: string): string | null {
  const v = p[key]
  return typeof v === 'string' && v.trim() ? v.trim() : null
}

/** A text field every row needs: a row without it stops the build. */
function required(p: Record<string, unknown>, key: string): string {
  const v = text(p, key)
  if (v === null) throw new Error(`volcano ${p.Volcano_Number}: no ${key}`)
  return v
}

/**
 * One eruption in the file: [start] for a single year, [start, end] for one
 * that ran on, and [start, end, 1] when the start is only roughly dated
 * (radiocarbon, tephra layers: the GVP gives an uncertainty or "?"), or
 * bounded ("before 1570"). Astronomical years.
 */
type EruptionRow = [number] | [number, number] | [number, number, 1]

/** Each volcano's confirmed eruptions, oldest first. "Uncertain" ones (the GVP doesn't know if they happened) are left out. */
async function eruptionsByVolcano(): Promise<Map<number, EruptionRow[]>> {
  const data = JSON.parse(await get(GVP_ERUPTIONS)) as { features: VolcanoFeature[] }
  const byVolcano = new Map<number, EruptionRow[]>()
  for (const { properties: p } of data.features) {
    if (p.Activity_Type === 'Uncertain Eruption') continue
    if (p.Activity_Type !== 'Confirmed Eruption')
      throw new Error(`eruption of ${p.Volcano_Number}: unknown activity type ${p.Activity_Type}`)
    const start = astronomical(p.StartDateYear)
    if (start === null) throw new Error(`eruption of ${p.Volcano_Number}: no start year`)
    // No end year: known only by when it began.
    const end = astronomical(p.EndDateYear) ?? start
    if (end < start) throw new Error(`eruption of ${p.Volcano_Number}: ends before it starts`)
    const rough = p.StartDateYearModifier !== null || p.StartDateYearUncertainty !== null
    const row: EruptionRow = rough ? [start, end, 1] : end === start ? [start] : [start, end]
    const list = byVolcano.get(p.Volcano_Number as number) ?? []
    list.push(row)
    byVolcano.set(p.Volcano_Number as number, list)
  }
  for (const list of byVolcano.values()) list.sort((a, b) => a[0] - b[0])
  return byVolcano
}

const gvp = JSON.parse(await get(GVP)) as { features: VolcanoFeature[] }
const eruptions = await eruptionsByVolcano()
// Row: [number, name, type or null, last eruption (astronomical year) or null, country or null,
// lon, lat, summary or null, confirmed eruptions (EruptionRow[], may be empty)]
const volcanoes = gvp.features
  .filter((f) => f.geometry)
  .map((f) => {
    const p = f.properties
    const [lon, lat] = f.geometry!.coordinates
    return [
      p.Volcano_Number,
      required(p, 'Volcano_Name'),
      text(p, 'Primary_Volcano_Type'),
      astronomical(p.Last_Eruption_Year),
      text(p, 'Country'),
      Math.round(lon * 1000) / 1000,
      Math.round(lat * 1000) / 1000,
      shortSummary(p.Geological_Summary),
      eruptions.get(p.Volcano_Number as number) ?? [],
    ]
  })
await writeFile(join(OUT, 'volcanoes.json'), JSON.stringify(volcanoes))
const eruptionCount = volcanoes.reduce((n, v) => n + (v[8] as EruptionRow[]).length, 0)
console.log(`volcanoes: ${volcanoes.length}, with ${eruptionCount} confirmed eruptions`)

const csv = (await get(ETOPO)).split('\n').slice(2).filter(Boolean)
const ROWS = 721
const COLS = 1441
if (csv.length !== ROWS * COLS) throw new Error(`expected ${ROWS * COLS} cells, got ${csv.length}`)
const grid = new Int16Array(ROWS * COLS)
// ERDDAP lists latitude ascending (south first); store north first.
csv.forEach((line, i) => {
  const [, , alt] = line.split(',')
  const srcRow = Math.floor(i / COLS)
  const col = i % COLS
  grid[(ROWS - 1 - srcRow) * COLS + col] = Math.max(
    -32768,
    Math.min(32767, Math.round(Number(alt))),
  )
})
await writeFile(join(OUT, 'elevation.bin'), new Uint8Array(grid.buffer))
await writeFile(
  join(OUT, 'SOURCES.txt'),
  `volcanoes.json: Global Volcanism Program, Smithsonian Institution, Volcanoes of the World (Holocene volcanoes and eruptions).
elevation.bin: NOAA ETOPO1 (public domain) via ERDDAP, sampled every 15 arc-minutes. Int16 little-endian, ${ROWS}x${COLS}, row 0 = 90N, col 0 = 180W.
`,
)
console.log(`elevation grid: ${ROWS}x${COLS}`)
