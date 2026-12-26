/**
 * Builds public/data/prehistory/: where early humans are known from.
 *
 *   sites.json  fossils and stone-tool cultures: the ROCEEH Out of Africa
 *               Database (ROAD, CC BY-SA 4.0; the file is shared under the same
 *               licence), with early sites of the Americas and Australia
 *               from scripts/lib/prehistorySites.ts
 *   dated.json  sites with radiocarbon dates before history begins: p3k14c
 *               (Bird et al. 2022, CC0), calibrated here with IntCal20,
 *               SHCal20 and Marine20
 *
 *   node scripts/build-prehistory-data.ts
 *
 * ROAD is read through its authors' R package, so this needs R with roadDB
 * installed (`install.packages("roadDB")`; on a Mac, `brew install r libpq`).
 */
import { execFile } from 'node:child_process'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { parseCsv } from './lib/csv.ts'
import { fetchWithRetry } from './lib/fetchRetry.ts'
import {
  AMERICAS_FROM,
  cultureName,
  EARLY_SITES,
  KNOWN_FROM,
  NOT_PEOPLE,
  REDATED,
  siteName,
  speciesOf,
  WORKED,
} from './lib/prehistorySites.ts'
import { calibrate, parseCurve } from './lib/radiocarbon.ts'

const OUT = join(import.meta.dirname, '..', 'public', 'data', 'prehistory')
const P3K14C =
  'https://raw.githubusercontent.com/people3k/p3k14c/2025.07/inst/p3k14c_scrubbed_fuzzed.csv'
/** Pre-history's last year, 4001 BCE, in years before 1950. */
const YOUNGEST = 5_950

/** A fossil's date says when within this factor (oldest over youngest), or it is left out. */
const MAX_FOSSIL_SPREAD = 3
/** Tools are often dated only to their culture's whole span: looser, but not "some time in the Ice Age". */
const MAX_TOOLS_SPREAD = 10

type Span = [from: number, to: number]
/** [species or null, culture or null, from, to] */
type Find = [string | null, string | null, number, number]

/** Spans of one thing at one place, joined where they overlap; oldest first. */
function joinSpans(spans: Span[]): Span[] {
  const joined: Span[] = []
  for (const [from, to] of spans.toSorted((a, b) => b[0] - a[0])) {
    const last = joined.at(-1)
    if (last && from >= last[1]) last[1] = Math.min(last[1], to)
    else joined.push([from, to])
  }
  return joined
}

const round = (degrees: number) => Math.round(degrees * 1000) / 1000

function number(text: string, what: string): number {
  const n = Number(text)
  if (text === '' || !Number.isFinite(n)) throw new Error(`${what} is not a number: "${text}"`)
  return n
}

async function buildSites() {
  const dir = await mkdtemp(join(tmpdir(), 'road-'))
  try {
    await promisify(execFile)('Rscript', [join(import.meta.dirname, 'lib', 'road.R'), dir])
    const read = async (name: string) => parseCsv(await readFile(join(dir, name), 'utf8'))
    const [assemblages, remains] = await Promise.all([
      read('assemblages.csv'),
      read('human_remains.csv'),
    ])

    const sites = new Map<string, { lat: number; lon: number; spans: Map<string, Span[]> }>()
    const add = (r: Record<string, string>, key: string, span: Span) => {
      let site = sites.get(r.locality_id)
      if (!site) {
        const lat = number(r.coord_y, `${r.locality_id}'s latitude`)
        const lon = number(r.coord_x, `${r.locality_id}'s longitude`)
        sites.set(r.locality_id, (site = { lat, lon, spans: new Map() }))
      }
      site.spans.set(key, [...(site.spans.get(key) ?? []), span])
    }
    const left = { undated: 0, loose: 0, outside: new Set<string>() }
    /** The find's dates, or null (counted) when missing or too loose to place it in time. */
    const spanOf = (r: Record<string, string>, maxSpread: number): Span | null => {
      if (!r.age_max || !r.age_min) {
        left.undated++
        return null
      }
      const [from, to] = [Number(r.age_max), Number(r.age_min)]
      if (from > maxSpread * Math.max(to, 1)) {
        left.loose++
        return null
      }
      return from >= YOUNGEST ? [from, to] : null
    }

    for (const r of remains) {
      const species = speciesOf(r.genus, r.species)
      if (!species) continue
      if (REDATED.some((d) => d.site === r.locality_id && d.species === species)) continue
      const span = spanOf(r, MAX_FOSSIL_SPREAD)
      if (!span) continue
      const [oldest, youngest] = KNOWN_FROM[species]
      if (span[1] > oldest || span[0] < youngest) {
        left.outside.add(`${r.locality_id}: ${r.genus} ${r.species}, ${span.join('–')}`)
        continue
      }
      // Within the time its species is known from.
      add(r, `s:${species}`, [Math.min(span[0], oldest), Math.max(span[1], youngest)])
    }
    for (const d of REDATED) {
      const r = remains.find((x) => x.locality_id === d.site)
      if (!r) throw new Error(`ROAD no longer has ${d.site}`)
      add(r, `s:${d.species}`, [d.from, d.to])
    }
    for (const r of assemblages) {
      if (r.archaeology !== 'TRUE') continue
      const span = spanOf(r, MAX_TOOLS_SPREAD)
      if (!span) continue
      for (const t of r.technocomplex.split(', ')) {
        const culture = cultureName(t)
        if (culture) add(r, `c:${culture}`, span)
      }
    }

    const rows: unknown[] = [...sites].map(([name, { lat, lon, spans }]) => [
      siteName(name),
      round(lat),
      round(lon),
      [...spans].flatMap(([key, list]) =>
        joinSpans(list).map(([from, to]): Find =>
          key.startsWith('s:') ? [key.slice(2), null, from, to] : [null, key.slice(2), from, to],
        ),
      ),
    ])
    for (const s of EARLY_SITES) {
      const find: Find = ['sapiens', s.what, s.from, s.to]
      rows.push([s.name, s.lat, s.lon, [find], s.doi, ...(s.debated ? [1] : [])])
    }
    console.log(
      `sites: ${rows.length}; left out ${left.undated} finds without dates, ${left.loose} dated too loosely, ` +
        `and these dated outside their species' time:\n  ${[...left.outside].join('\n  ')}`,
    )
    return rows
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

async function buildDated() {
  const text = async (url: string) => (await fetchWithRetry(url)).text()
  const [csv, ...curves] = await Promise.all([
    text(P3K14C),
    ...['intcal20', 'shcal20', 'marine20'].map((c) => text(`https://intcal.org/curves/${c}.14c`)),
  ])
  const [north, south, marine] = curves.map(parseCurve)

  const sites = new Map<string, { name: string; lat: number; lon: number; spans: Span[] }>()
  const left = { notPeople: 0, americas: 0, offCurve: 0 }
  for (const r of parseCsv(csv)) {
    // A date without a site, or whose place is only roughly known, can't be put on the map.
    const name = r.SiteName.trim()
    if (!name || !r.Long || !r.Lat || r.LocAccuracy === '0') continue
    const age = number(r.Age, `${r.LabID}'s age`)
    // Calendar ages are older than radiocarbon ages at this time, by 700 years or so.
    if (age < 4_900) continue
    const material = `${r.Material} ${r.Taxa}`
    if (NOT_PEOPLE.test(material) && !WORKED.test(material)) {
      left.notPeople++
      continue
    }
    const [lat, lon] = [number(r.Lat, `${name}'s latitude`), number(r.Long, `${name}'s longitude`)]
    const error = number(r.Error, `${r.LabID}'s error`)
    const span = calibrate(age, error, lat < 0 ? south : north)
    if (!span) {
      left.offCurve++
      continue
    }
    // Sea creatures take up old carbon and look centuries older; the database seldom says
    // whether a shell is from the sea, so its date covers both.
    if (/shell|coquill/i.test(material) && !/nut ?shell|eggshell|terrestrial/i.test(material)) {
      const fromSea = calibrate(age, error, marine)
      if (fromSea) span[1] = Math.min(span[1], fromSea[1])
    }
    if (span[0] < YOUNGEST) continue
    if (/America/.test(r.Continent) && span[0] > AMERICAS_FROM) {
      left.americas++
      continue
    }
    const key = `${name}|${lat.toFixed(2)}|${lon.toFixed(2)}`
    const site = sites.get(key) ?? { name, lat, lon, spans: [] }
    site.spans.push(span)
    sites.set(key, site)
  }
  console.log(
    `dated: ${sites.size} sites; left out ${left.notPeople} dates of animals and sediments, ` +
      `${left.americas} from the Americas before ${AMERICAS_FROM}, ${left.offCurve} beyond the curve`,
  )
  return [...sites.values()].map((s) => [s.name, round(s.lat), round(s.lon), joinSpans(s.spans)])
}

const [sites, dated] = await Promise.all([buildSites(), buildDated()])
await mkdir(OUT, { recursive: true })
await writeFile(join(OUT, 'sites.json'), JSON.stringify(sites))
await writeFile(join(OUT, 'dated.json'), JSON.stringify(dated))
