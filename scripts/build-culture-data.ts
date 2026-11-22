/**
 * Builds public/data/culture/countries.json: name, capital, official
 * languages and currency for each ISO 3166-1 alpha-2 code, from Wikidata
 * (CC0). Small and slow-changing, so it is self-hosted rather than fetched
 * per place.
 *
 *   node scripts/build-culture-data.ts
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const OUT = join(import.meta.dirname, '..', 'public', 'data', 'culture')
const QUERY = `SELECT ?iso ?countryLabel ?capitalLabel ?langLabel ?currencyLabel ?currencyCode WHERE {
  ?country wdt:P297 ?iso .
  OPTIONAL { ?country wdt:P36 ?capital }
  OPTIONAL { ?country wdt:P37 ?lang }
  OPTIONAL { ?country wdt:P38 ?currency . ?currency wdt:P498 ?currencyCode }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en" }
}`

async function query(): Promise<string> {
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const res = await fetch('https://query.wikidata.org/sparql', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Accept: 'text/tab-separated-values',
          'User-Agent': 'PhiloTerra-dataset-build/0.1 (personal non-commercial project)',
        },
        body: new URLSearchParams({ query: QUERY }),
      })
      if (res.ok) return await res.text()
      console.warn(`HTTP ${res.status}, retrying…`)
    } catch (err) {
      console.warn(`network error (${(err as Error).message}), retrying…`)
    }
    await new Promise((r) => setTimeout(r, 10_000 * (attempt + 1)))
  }
  throw new Error('query failed')
}

/** "Italy"@en → Italy; Q-ids (no English label) → '' */
function text(cell = ''): string {
  const v = cell.replace(/^"(.*)"(@[\w-]+)?$/, '$1').replace(/\\"/g, '"')
  return /^Q\d+$/.test(v) || v.startsWith('<') ? '' : v
}

interface Acc {
  names: Map<string, number>
  capitals: Set<string>
  languages: Set<string>
  currencies: Map<string, string>
}

const lines = (await query()).split('\n').slice(1).filter(Boolean)
const byIso = new Map<string, Acc>()
for (const line of lines) {
  const [iso, name, capital, lang, currency, code] = line.split('\t').map(text)
  if (!/^[A-Z]{2}$/.test(iso)) continue
  const acc = byIso.get(iso) ?? {
    names: new Map(),
    capitals: new Set(),
    languages: new Set(),
    currencies: new Map(),
  }
  if (name) acc.names.set(name, (acc.names.get(name) ?? 0) + 1)
  if (capital) acc.capitals.add(capital)
  if (lang) acc.languages.add(lang)
  if (code) acc.currencies.set(code, currency)
  byIso.set(iso, acc)
}

const countries: Record<string, object> = {}
for (const [iso, a] of [...byIso].sort()) {
  // Several items can share a code (e.g. historical states); keep the most common name.
  const name = [...a.names].sort((x, y) => y[1] - x[1])[0]?.[0]
  if (!name) continue
  countries[iso] = {
    name,
    capitals: [...a.capitals].sort(),
    languages: [...a.languages].sort(),
    currencies: [...a.currencies].map(([code, label]) => ({ code, name: label })),
  }
}

await mkdir(OUT, { recursive: true })
await writeFile(join(OUT, 'countries.json'), JSON.stringify(countries))
console.log(`countries: ${Object.keys(countries).length}`)
