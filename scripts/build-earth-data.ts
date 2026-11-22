/**
 * Builds self-hosted Earth datasets under public/data/earth/:
 *
 *  - volcanoes.json: Holocene volcanoes from the Smithsonian Global
 *    Volcanism Program (VOTW). Their web service doesn't allow browser
 *    (CORS) requests, so we keep a snapshot. Please cite: Global Volcanism
 *    Program, Smithsonian Institution.
 *  - elevation.bin: a 0.25° global elevation/depth grid (Int16, metres,
 *    row 0 = 90°N, 1441 columns from 180°W) sampled from NOAA ETOPO1 (public
 *    domain) via ERDDAP. Used for sea depth, which no free point API offers.
 *
 *   node scripts/build-earth-data.ts
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const OUT = join(import.meta.dirname, '..', 'public', 'data', 'earth')
const GVP =
  'https://webservices.volcano.si.edu/geoserver/GVP-VOTW/ows?service=WFS&version=2.0.0&request=GetFeature&typeName=GVP-VOTW:Smithsonian_VOTW_Holocene_Volcanoes&outputFormat=application/json'
const ETOPO =
  'https://coastwatch.pfeg.noaa.gov/erddap/griddap/etopo180.csv?altitude%5B(-90):15:(90)%5D%5B(-180):15:(180)%5D'

async function get(url: string): Promise<string> {
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const res = await fetch(url)
      if (res.ok) return await res.text()
      console.warn(`HTTP ${res.status}, retrying…`)
    } catch (err) {
      console.warn(`network error (${(err as Error).message}), retrying…`)
    }
    await new Promise((r) => setTimeout(r, 5000 * (attempt + 1)))
  }
  throw new Error(`failed: ${url}`)
}

/** GVP years: negative = BCE with no year zero; convert to astronomical years. */
function astronomical(y: unknown): number | null {
  if (typeof y !== 'number' || !Number.isFinite(y)) return null
  return y < 0 ? y + 1 : y
}

/** First two sentences, to keep the file small. */
function shortSummary(text: unknown): string {
  if (typeof text !== 'string') return ''
  const sentences = text.match(/[^.!?]+[.!?]+/g) ?? [text]
  return sentences.slice(0, 2).join('').trim().slice(0, 400)
}

interface VolcanoFeature {
  geometry: { coordinates: [number, number] } | null
  properties: Record<string, unknown>
}

await mkdir(OUT, { recursive: true })

const gvp = JSON.parse(await get(GVP)) as { features: VolcanoFeature[] }
// Row: [number, name, type, lastEruption (astronomical year or null), country, lon, lat, summary]
const volcanoes = gvp.features
  .filter((f) => f.geometry)
  .map((f) => {
    const p = f.properties
    const [lon, lat] = f.geometry!.coordinates
    return [
      p.Volcano_Number,
      p.Volcano_Name,
      p.Primary_Volcano_Type,
      astronomical(p.Last_Eruption_Year),
      p.Country,
      Math.round(lon * 1000) / 1000,
      Math.round(lat * 1000) / 1000,
      shortSummary(p.Geological_Summary),
    ]
  })
await writeFile(join(OUT, 'volcanoes.json'), JSON.stringify(volcanoes))
console.log(`volcanoes: ${volcanoes.length}`)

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
  `volcanoes.json: Global Volcanism Program, Smithsonian Institution, Volcanoes of the World (Holocene list).
elevation.bin: NOAA ETOPO1 (public domain) via ERDDAP, sampled every 15 arc-minutes. Int16 little-endian, ${ROWS}x${COLS}, row 0 = 90N, col 0 = 180W.
`,
)
console.log(`elevation grid: ${ROWS}x${COLS}`)
