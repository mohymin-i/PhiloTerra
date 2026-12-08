/**
 * Builds public/data/culture/countries.json: name, capital, official
 * languages and currency for each ISO 3166-1 alpha-2 code, from Wikidata
 * (CC0). Small and slow-changing, so it is self-hosted rather than fetched
 * per place. Languages official in only part of a country (Hawaiian, in
 * Hawaii) are kept apart from the nationwide ones.
 *
 *   node scripts/build-culture-data.ts
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fetchWithRetry } from './lib/fetchRetry.ts'

const OUT = join(import.meta.dirname, '..', 'public', 'data', 'culture')
const QUERY = `SELECT ?iso ?countryLabel ?capitalLabel ?currencyLabel ?currencyCode WHERE {
  ?country wdt:P297 ?iso .
  OPTIONAL { ?country wdt:P36 ?capital }
  OPTIONAL { ?country wdt:P38 ?currency . ?currency wdt:P498 ?currencyCode }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul" }
}`

/**
 * Official languages: each statement Wikidata ranks best (those wdt:P37
 * gives), with the places it applies to, if any ("applies to part" or
 * "jurisdiction", when that has coordinates: Hawaii or Flanders, not a
 * variety such as "spoken language").
 */
const LANGUAGES = `SELECT ?iso ?statement ?langLabel ?place WHERE {
  ?country wdt:P297 ?iso ; p:P37 ?statement .
  ?statement a wikibase:BestRank ; ps:P37 ?lang .
  OPTIONAL {
    { ?statement pq:P518 ?place } UNION { ?statement pq:P1001 ?place }
    ?place wdt:P625 []
  }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul" }
}`

async function query(sparql: string): Promise<string> {
  const init = {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'text/tab-separated-values',
      'User-Agent': 'PhiloTerra-dataset-build/0.1 (personal non-commercial project)',
    },
    body: new URLSearchParams({ query: sparql }),
  }
  const res = await fetchWithRetry('https://query.wikidata.org/sparql', init, { delayMs: 10_000 })
  return res.text()
}

/**
 * "Italy"@en → Italy; Q-ids (no name in English or "mul", the name for all
 * languages that Wikidata now gives Oslo instead of an English one) → ''
 */
function text(cell = ''): string {
  const v = cell.replace(/^"(.*)"(@[\w-]+)?$/, '$1').replace(/\\"/g, '"')
  return /^Q\d+$/.test(v) || v.startsWith('<') ? '' : v
}

interface Acc {
  names: Map<string, number>
  capitals: Set<string>
  currencies: Map<string, string>
}

const rows = (tsv: string) => tsv.split('\n').slice(1).filter(Boolean)
const isIso = (code: string) => /^[A-Z]{2}$/.test(code)

const byIso = new Map<string, Acc>()
for (const line of rows(await query(QUERY))) {
  const [iso, name, capital, currency, code] = line.split('\t').map(text)
  if (!isIso(iso)) continue
  const acc = byIso.get(iso) ?? { names: new Map(), capitals: new Set(), currencies: new Map() }
  if (name) acc.names.set(name, (acc.names.get(name) ?? 0) + 1)
  if (capital) acc.capitals.add(capital)
  if (code) acc.currencies.set(code, currency)
  byIso.set(iso, acc)
}

// One row per statement and place: a statement is regional if it applies to a place.
const statements = new Map<string, { iso: string; lang: string; regional: boolean }>()
for (const line of rows(await query(LANGUAGES))) {
  const [isoCell, statement, langCell, place] = line.split('\t')
  const iso = text(isoCell)
  const lang = text(langCell)
  if (!isIso(iso) || !lang) continue
  const key = `${iso} ${statement}`
  const s = statements.get(key) ?? { iso, lang, regional: false }
  if (place) s.regional = true
  statements.set(key, s)
}
const nationwide = new Map<string, Set<string>>()
const regional = new Map<string, Set<string>>()
for (const s of statements.values()) {
  const into = s.regional ? regional : nationwide
  into.set(s.iso, (into.get(s.iso) ?? new Set()).add(s.lang))
}

const countries: Record<string, object> = {}
for (const [iso, a] of [...byIso].sort()) {
  // Several items can share a code (e.g. historical states); keep the most common name.
  const name = [...a.names].sort((x, y) => y[1] - x[1])[0]?.[0]
  if (!name) continue
  // A country with no official language in Wikidata has none to list.
  const languages = [...(nationwide.get(iso) ?? [])].sort()
  const partly = [...(regional.get(iso) ?? [])].filter((l) => !languages.includes(l)).sort()
  countries[iso] = {
    name,
    capitals: [...a.capitals].sort(),
    languages,
    ...(partly.length > 0 && { regionalLanguages: partly }),
    currencies: [...a.currencies].map(([code, label]) => ({ code, name: label })),
  }
}

await mkdir(OUT, { recursive: true })
await writeFile(join(OUT, 'countries.json'), JSON.stringify(countries))
console.log(`countries: ${Object.keys(countries).length}`)
