/**
 * Builds public/data/culture/countries.json: name, capital, official
 * languages and currency for each ISO 3166-1 alpha-2 code, from Wikidata
 * (CC0). Small and slow-changing, so it is self-hosted rather than fetched
 * per place. Languages and currencies of only part of a country (Hawaiian,
 * in Hawaii; the CFP franc, in French Polynesia) are kept apart from the
 * nationwide ones. Wikidata's errors found so far are put right
 * (LANGUAGE_FIXES).
 *
 *   node scripts/build-culture-data.ts
 */
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fetchWithRetry } from './lib/fetchRetry.ts'
import { changedNames, cleanText } from './lib/snapshot.ts'

const OUT = join(import.meta.dirname, '..', 'public', 'data', 'culture')
const QUERY = `SELECT ?iso ?countryLabel ?capitalLabel WHERE {
  ?country wdt:P297 ?iso .
  OPTIONAL { ?country wdt:P36 ?capital }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul" }
}`

/**
 * The places a statement applies to, if any ("applies to part" or
 * "jurisdiction", when that has coordinates: Hawaii or Flanders, not a
 * variety such as "spoken language").
 */
const PLACE = `OPTIONAL {
    { ?statement pq:P518 ?place } UNION { ?statement pq:P1001 ?place }
    ?place wdt:P625 []
  }`

/** Official languages: each statement Wikidata ranks best (those wdt:P37 gives), with its places. */
const LANGUAGES = `SELECT ?iso ?statement ?place ?langLabel WHERE {
  ?country wdt:P297 ?iso ; p:P37 ?statement .
  ?statement a wikibase:BestRank ; ps:P37 ?lang .
  ${PLACE}
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul" }
}`

/**
 * Currencies, as languages, without those that have ended: a statement
 * with an end time (Bosnia's dinar, 1998), a code with one (the złoty's
 * PLZ, 1997) or ranked below another (the lira's TRL), and a currency left
 * with no code of three letters (the Zimbabwean dollar's four, all ended;
 * "203", the koruna's ISO number).
 */
const CURRENCIES = `SELECT ?iso ?statement ?place ?currencyLabel ?code WHERE {
  ?country wdt:P297 ?iso ; p:P38 ?statement .
  ?statement a wikibase:BestRank ; ps:P38 ?currency .
  FILTER NOT EXISTS { ?statement pq:P582 ?end . FILTER(?end <= NOW()) }
  ?currency p:P498 ?codeStatement .
  ?codeStatement a wikibase:BestRank ; ps:P498 ?code .
  FILTER NOT EXISTS { ?codeStatement pq:P582 ?codeEnd . FILTER(?codeEnd <= NOW()) }
  FILTER(REGEX(?code, "^[A-Z]{3}$"))
  ${PLACE}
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
  const v = cleanText(cell.replace(/^"(.*)"(@[\w-]+)?$/, '$1').replace(/\\"/g, '"'))
  return /^Q\d+$/.test(v) || v.startsWith('<') ? '' : v
}

interface Acc {
  names: Map<string, number>
  capitals: Set<string>
}

const rows = (tsv: string) => tsv.split('\n').slice(1).filter(Boolean)
const isIso = (code: string) => /^[A-Z]{2}$/.test(code)

const byIso = new Map<string, Acc>()
for (const line of rows(await query(QUERY))) {
  const [iso, name, capital] = line.split('\t').map(text)
  if (!isIso(iso)) continue
  const acc = byIso.get(iso) ?? { names: new Map(), capitals: new Set() }
  if (name) acc.names.set(name, (acc.names.get(name) ?? 0) + 1)
  if (capital) acc.capitals.add(capital)
  byIso.set(iso, acc)
}

/**
 * Each country's values (in rows of iso, statement, place, then the
 * value's cells), split into those for the whole country and those only
 * for part of it, which are left out where they are also nationwide. A
 * statement is regional if it applies to a place.
 */
function byReach(tsv: string, valueOf: (cells: string[]) => string | null) {
  const statements = new Map<string, { iso: string; value: string; regional: boolean }>()
  for (const line of rows(tsv)) {
    const [isoCell, statement, place, ...cells] = line.split('\t')
    const iso = text(isoCell)
    const value = valueOf(cells.map(text))
    if (!isIso(iso) || !value) continue
    const key = `${iso} ${statement} ${value}`
    const s = statements.get(key) ?? { iso, value, regional: false }
    if (place) s.regional = true
    statements.set(key, s)
  }
  const nationwide = new Map<string, Set<string>>()
  const regional = new Map<string, Set<string>>()
  for (const s of statements.values()) {
    const into = s.regional ? regional : nationwide
    into.set(s.iso, (into.get(s.iso) ?? new Set()).add(s.value))
  }
  // A country with none in Wikidata has none to list.
  return (iso: string) => {
    const whole = [...(nationwide.get(iso) ?? [])].sort()
    return {
      whole,
      partly: [...(regional.get(iso) ?? [])].filter((v) => !whole.includes(v)).sort(),
    }
  }
}

/**
 * Official languages Wikidata has wrong, by country: what it gives (checked
 * on every build, so a fix made there is reported and this one can go) and
 * what the country's law says.
 */
const LANGUAGE_FIXES: Record<string, { wikidata: string[]; languages: string[] }> = {
  // Constitution of the Philippines (1987), art. XIV sec. 7: Filipino and,
  // "until otherwise provided by law", English. Taglish is their mixture.
  PH: { wikidata: ['English', 'Filipino', 'Taglish'], languages: ['English', 'Filipino'] },
  // Basic Law of Hong Kong, art. 9, and the Official Languages Ordinance:
  // Chinese and English. Wikidata ranks Standard Chinese above both.
  HK: { wikidata: ['Standard Chinese'], languages: ['Chinese', 'English'] },
  // Putonghua is Standard Chinese's name in Chinese.
  CN: { wikidata: ['Putonghua'], languages: ['Standard Chinese'] },
}

function fixedLanguages(iso: string, found: string[]): string[] {
  const fix = LANGUAGE_FIXES[iso]
  if (!fix) return found
  if (fix.wikidata.join() === found.join()) return fix.languages
  console.warn(`${iso}: Wikidata now gives ${found.join(', ')}; check LANGUAGE_FIXES`)
  return found
}

const languagesOf = byReach(await query(LANGUAGES), ([lang]) => lang || null)
const currenciesOf = byReach(await query(CURRENCIES), ([name, code]) =>
  name && code ? `${code}\t${name}` : null,
)
const currency = (value: string) => {
  const [code, name] = value.split('\t')
  return { code, name }
}

const countries: Record<string, object> = {}
for (const [iso, a] of [...byIso].sort()) {
  // Several items can share a code (e.g. historical states); keep the most common name.
  const name = [...a.names].sort((x, y) => y[1] - x[1])[0]?.[0]
  if (!name) continue
  const languages = languagesOf(iso)
  const currencies = currenciesOf(iso)
  countries[iso] = {
    name,
    capitals: [...a.capitals].sort(),
    languages: fixedLanguages(iso, languages.whole),
    ...(languages.partly.length > 0 && { regionalLanguages: languages.partly }),
    currencies: currencies.whole.map(currency),
    ...(currencies.partly.length > 0 && { regionalCurrencies: currencies.partly.map(currency) }),
  }
}

/** Each country's facts on a line, to compare with those shipped now. */
const facts = (all: Record<string, object>) =>
  new Map(Object.entries(all).map(([iso, c]) => [iso, JSON.stringify(c)]))
const shipped = join(OUT, 'countries.json')
const before = existsSync(shipped) ? JSON.parse(await readFile(shipped, 'utf8')) : {}
console.log(changedNames('countries', facts(before), facts(countries)))

await mkdir(OUT, { recursive: true })
await writeFile(join(OUT, 'countries.json'), JSON.stringify(countries))
console.log(`countries: ${Object.keys(countries).length}`)
