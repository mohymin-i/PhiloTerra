/**
 * Builds the self-hosted star catalog for the planetarium:
 * public/data/sky/stars.json (naked-eye stars) and constellations.json.
 *
 * Sources:
 *  - HYG database v4.1 (astronexus), CC BY-SA 4.0: positions, proper motion,
 *    magnitude, colour index and proper names.
 *  - d3-celestial (Olaf Frohn), BSD-3-Clause: constellation lines and names.
 *    Line vertices are snapped to catalog stars, so the figures move with
 *    proper motion when the planetarium shows the distant past or future.
 *
 *   node scripts/build-sky-data.ts
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fetchWithRetry } from './lib/fetchRetry.ts'

const OUT = join(import.meta.dirname, '..', 'public', 'data', 'sky')
const HYG =
  'https://raw.githubusercontent.com/astronexus/HYG-Database/main/hyg/CURRENT/hygdata_v41.csv'
const D3 = 'https://raw.githubusercontent.com/ofrohn/d3-celestial/master/data'
/** Naked-eye limit under a perfectly dark sky. */
const MAG_LIMIT = 6.5
/** Max distance (degrees) between a line vertex and the star it is snapped to. */
const SNAP_DEG = 0.3

const get = async (url: string) => (await fetchWithRetry(url)).text()

/** Minimal CSV line parser (HYG quotes some fields). */
function parseCsvLine(line: string): string[] {
  const out: string[] = []
  let cur = ''
  let quoted = false
  for (const ch of line) {
    if (ch === '"') quoted = !quoted
    else if (ch === ',' && !quoted) {
      out.push(cur)
      cur = ''
    } else cur += ch
  }
  out.push(cur)
  return out
}

interface Star {
  ra: number // degrees, J2000
  dec: number
  mag: number
  /** B−V colour index; null where HYG has none. */
  ci: number | null
  pmra: number // mas/yr, includes cos(dec)
  pmdec: number
  name: string
}

const [header, ...lines] = (await get(HYG)).split('\n').filter(Boolean)
const cols = parseCsvLine(header)
const col = (name: string) => cols.indexOf(name)
const [cRa, cDec, cMag, cCi, cPmra, cPmdec, cProper, cId] = [
  'ra',
  'dec',
  'mag',
  'ci',
  'pmra',
  'pmdec',
  'proper',
  'id',
].map(col)

/** A numeric field, which must be present (an empty field is not zero). */
function required(f: string[], i: number): number {
  const v = Number(f[i])
  if (f[i] === '' || !Number.isFinite(v)) throw new Error(`star ${f[cId]}: no ${cols[i]}`)
  return v
}

const stars: Star[] = []
for (const line of lines) {
  const f = parseCsvLine(line)
  const mag = Number(f[cMag])
  if (f[cId] === '0' || !(mag <= MAG_LIMIT)) continue // id 0 is the Sun
  stars.push({
    ra: required(f, cRa) * 15,
    dec: required(f, cDec),
    mag,
    ci: f[cCi] === '' ? null : required(f, cCi),
    pmra: required(f, cPmra),
    pmdec: required(f, cPmdec),
    name: f[cProper] ?? '',
  })
}
stars.sort((a, b) => a.mag - b.mag)
console.log(
  `${stars.length} stars brighter than magnitude ${MAG_LIMIT}, ${stars.filter((s) => s.ci === null).length} without a colour index`,
)

function angularDistance(ra1: number, dec1: number, ra2: number, dec2: number): number {
  const r = Math.PI / 180
  const c =
    Math.sin(dec1 * r) * Math.sin(dec2 * r) +
    Math.cos(dec1 * r) * Math.cos(dec2 * r) * Math.cos((ra1 - ra2) * r)
  return Math.acos(Math.min(1, Math.max(-1, c))) / r
}

function nearestStar(ra: number, dec: number): number {
  let best = -1
  let bestD = SNAP_DEG
  for (let i = 0; i < stars.length; i++) {
    if (Math.abs(stars[i].dec - dec) > bestD) continue
    const d = angularDistance(ra, dec, stars[i].ra, stars[i].dec)
    if (d < bestD) {
      best = i
      bestD = d
    }
  }
  return best
}

interface LineFeature {
  id: string
  geometry: { coordinates: [number, number][][] }
}
interface NameFeature {
  id: string
  properties: { name: string }
}

const linesGeo = JSON.parse(await get(`${D3}/constellations.lines.json`)) as {
  features: LineFeature[]
}
const namesGeo = JSON.parse(await get(`${D3}/constellations.json`)) as { features: NameFeature[] }
const names = new Map(namesGeo.features.map((f) => [f.id, f.properties.name]))

let unsnapped = 0
const constellations = linesGeo.features.map((f) => {
  const polylines = f.geometry.coordinates
    .map((line) =>
      line
        .map(([ra, dec]) => {
          const i = nearestStar(ra < 0 ? ra + 360 : ra, dec)
          if (i < 0) unsnapped++
          return i
        })
        .filter((i) => i >= 0),
    )
    .filter((l) => l.length >= 2)
  return [f.id, names.get(f.id) ?? f.id, polylines] as const
})
console.log(
  `${constellations.length} constellations; ${unsnapped} vertices without a matching star`,
)

const round = (v: number, d: number) => Math.round(v * 10 ** d) / 10 ** d
await mkdir(OUT, { recursive: true })
// Row: [raDeg, decDeg, mag, colourIndex, pmRA mas/yr, pmDec mas/yr, name]
await writeFile(
  join(OUT, 'stars.json'),
  JSON.stringify(
    stars.map((s) => [
      round(s.ra, 4),
      round(s.dec, 4),
      round(s.mag, 2),
      s.ci === null ? null : round(s.ci, 2),
      round(s.pmra, 1),
      round(s.pmdec, 1),
      s.name,
    ]),
  ),
)
await writeFile(join(OUT, 'constellations.json'), JSON.stringify(constellations))
await writeFile(
  join(OUT, 'SOURCES.txt'),
  `stars.json: derived from the HYG database v4.1 (https://github.com/astronexus/HYG-Database), CC BY-SA 4.0.
constellations.json: derived from d3-celestial (https://github.com/ofrohn/d3-celestial), BSD-3-Clause, (c) Olaf Frohn.
`,
)
console.log(`wrote ${OUT}`)
