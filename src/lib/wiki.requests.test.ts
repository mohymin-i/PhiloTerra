/**
 * The Wikipedia and Wikidata requests behind the Wikipedia panel, run
 * against a small fake of the APIs that answers as they do.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as fetcher from './fetcher'
import { articleByTitle, checkWikimedia, nearbyArticles, regionArticle } from './wiki'

vi.mock('./fetcher', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./fetcher')>()),
  fetchJson: vi.fn(),
}))
const fetchJson = vi.mocked(fetcher.fetchJson)

interface Item {
  id: string
  /** The country items it lies in (P17). */
  in: string[]
  label?: string
  mul?: string
  aliases?: string[]
  enwiki?: string
}

interface FakeWiki {
  /** Items holding each ISO country code (P297), best match first. */
  countries: Record<string, Item[]>
  /** Items with an ISO 3166-2 code (P300), in search ranking order. */
  regions: Item[]
  /** Wikipedia pages by title; any other title is missing. */
  pages: Record<string, { pageid: number; description?: string }>
  /** Titles that redirect to another page, or to a section of it. */
  redirects?: Record<string, { to: string; tofragment?: string }>
  /** Pages around a point, for geosearch. */
  nearby?: { pageid: number; title: string; lat?: number; lon?: number }[]
  /** Word counts by page id; pages not here aren't in the search index. */
  words?: Record<number, number>
}

/** Answers requests as Wikidata and Wikipedia would for the given world. */
function serve(world: FakeWiki) {
  const allItems = [...Object.values(world.countries).flat(), ...world.regions]
  fetchJson.mockImplementation(async (url: string) => {
    const u = new URL(url)
    const q = Object.fromEntries(u.searchParams)
    if (u.host === 'www.wikidata.org' && q.list === 'search') {
      const limit = Number(q.srlimit)
      const iso = /^haswbstatement:P297=(\w+)$/.exec(q.srsearch)
      if (iso)
        return { query: { search: (world.countries[iso[1]] ?? []).slice(0, limit).map(hit) } }
      // `"phrase" haswbstatement:P17=Q1|P17=Q2 haswbstatement:P300`
      const m = /^"([^"]*)" haswbstatement:((?:P17=Q\d+\|?)+) haswbstatement:P300$/.exec(q.srsearch)
      if (!m) throw new Error(`unexpected search ${q.srsearch}`)
      const phrase = words(m[1])
      const inAny = m[2].split('|').map((s) => s.slice('P17='.length))
      // Like CirrusSearch, the phrase's words may be anywhere in any name.
      const found = world.regions.filter(
        (r) =>
          r.in.some((c) => inAny.includes(c)) &&
          [r.label, r.mul, ...(r.aliases ?? [])].some((n) => n && words(n).includes(phrase)),
      )
      return { query: { search: found.slice(0, limit).map(hit) } }
    }
    if (u.host === 'www.wikidata.org' && q.action === 'wbgetentities') {
      const ids = q.ids.split('|')
      if (new Set(ids).size !== ids.length) throw new Error(`duplicate ids ${q.ids}`)
      const entities = Object.fromEntries(
        ids.map((id) => {
          const item = allItems.find((i) => i.id === id)
          if (!item) return [id, { id, missing: '' }]
          return [
            id,
            {
              labels: {
                ...(item.label && { en: { value: item.label } }),
                ...(item.mul && { mul: { value: item.mul } }),
              },
              aliases: item.aliases ? { en: item.aliases.map((value) => ({ value })) } : {},
              sitelinks: item.enwiki ? { enwiki: { title: item.enwiki } } : {},
            },
          ]
        }),
      )
      return { entities }
    }
    if (u.host === 'en.wikipedia.org' && q.titles) {
      // Another language's title gets no page, only where it leads.
      if (/^[a-z]{2}:/.test(q.titles)) return { query: { interwiki: [{ title: q.titles }] } }
      const redirect = q.redirects ? world.redirects?.[q.titles] : undefined
      const title = redirect?.to ?? q.titles
      const page = world.pages[title]
      return {
        query: {
          ...(redirect && { redirects: [{ from: q.titles, ...redirect }] }),
          pages: [
            page
              ? { ...page, title, fullurl: `https://en.wikipedia.org/wiki/${title}` }
              : { title, missing: true },
          ],
        },
      }
    }
    if (u.host === 'en.wikipedia.org' && q.generator === 'geosearch') {
      const pages = (world.nearby ?? []).slice(0, Number(q.ggslimit)).map((p) => ({
        pageid: p.pageid,
        title: p.title,
        fullurl: `https://en.wikipedia.org/?curid=${p.pageid}`,
        ...(p.lat !== undefined && { coordinates: [{ lat: p.lat, lon: p.lon }] }),
      }))
      return pages.length ? { query: { pages } } : { batchcomplete: true }
    }
    if (u.host === 'en.wikipedia.org' && q.list === 'search') {
      const ids = q.srsearch
        .replace(/^pageid:/, '')
        .split('|')
        .map(Number)
      const search = ids
        .filter((id) => world.words?.[id] !== undefined)
        .slice(0, Number(q.srlimit))
        .map((pageid) => ({ pageid, title: `Page ${pageid}`, wordcount: world.words![pageid] }))
      return { query: { search } }
    }
    throw new Error(`unexpected request ${url}`)
  })
}

const hit = (item: Item) => ({ title: item.id })

/** A name's words, as a search index splits them: punctuation is a space. */
const words = (s: string) =>
  ` ${s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()} `

/** The `srsearch` of every Wikidata search made. */
const wikidataSearches = () =>
  fetchJson.mock.calls
    .map(([url]) => new URL(url))
    .filter((u) => u.host === 'www.wikidata.org' && u.searchParams.get('list') === 'search')
    .map((u) => u.searchParams.get('srsearch'))

const india: Item = { id: 'Q668', in: ['Q668'], label: 'India', enwiki: 'India' }
const pakistan: Item = { id: 'Q843', in: ['Q843'], label: 'Pakistan', enwiki: 'Pakistan' }
const pages = {
  India: { pageid: 14533, description: 'Country in South Asia' },
  Pakistan: { pageid: 23235, description: 'Country in South Asia' },
  'Punjab, India': { pageid: 1, description: 'State in northwestern India' },
  'Punjab, Pakistan': { pageid: 2, description: 'Province of Pakistan' },
}

beforeEach(() => {
  fetchJson.mockReset()
})

describe("a place's state or province article", () => {
  it("finds the state of that name in the place's own country", async () => {
    serve({
      countries: { IN: [india], PK: [pakistan] },
      regions: [
        { id: 'Q4478', in: ['Q843'], label: 'Punjab', enwiki: 'Punjab, Pakistan' },
        { id: 'Q22424', in: ['Q668'], label: 'Punjab', enwiki: 'Punjab, India' },
      ],
      pages,
    })
    expect(await regionArticle('Punjab', 'IN')).toMatchObject({
      title: 'Punjab, India',
      level: 'state',
    })
    expect(await regionArticle('Punjab', 'PK')).toMatchObject({
      title: 'Punjab, Pakistan',
      description: 'Province of Pakistan',
      level: 'state',
    })
  })

  it('looks in every item holding the country code, whichever ranks first', async () => {
    // North Holland lies in the Netherlands (Q55), not in the Kingdom
    // (Q29999), which may rank first for "NL".
    serve({
      countries: {
        NL: [
          {
            id: 'Q29999',
            in: [],
            label: 'Kingdom of the Netherlands',
            enwiki: 'Kingdom of the Netherlands',
          },
          { id: 'Q55', in: [], label: 'Netherlands', enwiki: 'Netherlands' },
        ],
      },
      regions: [{ id: 'Q701', in: ['Q55'], label: 'North Holland', enwiki: 'North Holland' }],
      pages: { 'North Holland': { pageid: 7 }, 'Kingdom of the Netherlands': { pageid: 8 } },
    })
    expect(await regionArticle('North Holland', 'NL')).toMatchObject({
      title: 'North Holland',
      level: 'state',
    })
  })

  it('passes over search hits that only contain the name', async () => {
    serve({
      countries: { IN: [india] },
      regions: [
        { id: 'Q1', in: ['Q668'], label: 'East Punjab', enwiki: 'East Punjab' },
        { id: 'Q22424', in: ['Q668'], label: 'Punjab', enwiki: 'Punjab, India' },
      ],
      pages: { ...pages, 'East Punjab': { pageid: 3 } },
    })
    expect(await regionArticle('Punjab', 'IN')).toMatchObject({ title: 'Punjab, India' })
  })

  it('knows a state by an alias, or by the label shared by all languages', async () => {
    serve({
      countries: { CN: [{ id: 'Q148', in: [], label: 'China', enwiki: 'China' }] },
      regions: [
        {
          id: 'Q17269',
          in: ['Q148'],
          label: 'Tibet Autonomous Region',
          aliases: ['Xizang Autonomous Region'],
          enwiki: 'Tibet Autonomous Region',
        },
        { id: 'Q15184', in: ['Q148'], mul: 'Guangdong', enwiki: 'Guangdong' },
      ],
      pages: { 'Tibet Autonomous Region': { pageid: 4 }, Guangdong: { pageid: 5 } },
    })
    expect(await regionArticle('Xizang Autonomous Region', 'CN')).toMatchObject({
      title: 'Tibet Autonomous Region',
    })
    expect(await regionArticle('Guangdong', 'CN')).toMatchObject({ title: 'Guangdong' })
  })

  it('knows a name written with a typographic apostrophe or dash', async () => {
    serve({
      countries: {
        NZ: [{ id: 'Q664', in: [], label: 'New Zealand', enwiki: 'New Zealand' }],
        PL: [{ id: 'Q36', in: [], label: 'Poland', enwiki: 'Poland' }],
      },
      regions: [
        { id: 'Q1', in: ['Q664'], label: "Hawke's Bay Region", enwiki: "Hawke's Bay Region" },
        {
          id: 'Q2',
          in: ['Q36'],
          label: 'Kuyavian-Pomeranian Voivodeship',
          enwiki: 'Kuyavian–Pomeranian Voivodeship',
        },
      ],
      pages: {
        "Hawke's Bay Region": { pageid: 6 },
        'Kuyavian–Pomeranian Voivodeship': { pageid: 10 },
      },
    })
    expect(await regionArticle('Hawke’s Bay Region', 'NZ')).toMatchObject({ level: 'state' })
    expect(await regionArticle('Kuyavian–Pomeranian Voivodeship', 'PL')).toMatchObject({
      level: 'state',
    })
  })

  it("falls back to the country's article where the state has none in English", async () => {
    serve({
      countries: { IN: [india] },
      regions: [{ id: 'Q22424', in: ['Q668'], label: 'Punjab' }],
      pages,
    })
    expect(await regionArticle('Punjab', 'IN')).toMatchObject({
      title: 'India',
      level: 'country',
    })
  })

  it("falls back to the country's article where Wikidata has no such state", async () => {
    serve({ countries: { IN: [india] }, regions: [], pages })
    expect(await regionArticle('Atlantis', 'IN')).toMatchObject({
      title: 'India',
      level: 'country',
    })
  })

  it('goes straight to the country where there is no state, without searching for one', async () => {
    serve({
      countries: { SG: [{ id: 'Q334', in: [], label: 'Singapore', enwiki: 'Singapore' }] },
      regions: [],
      pages: { Singapore: { pageid: 27318 } },
    })
    for (const state of [undefined, '', '  ', '""']) {
      expect(await regionArticle(state, 'SG')).toMatchObject({
        title: 'Singapore',
        level: 'country',
      })
    }
    expect(wikidataSearches().every((s) => s?.startsWith('haswbstatement:P297='))).toBe(true)
  })

  it('asks nothing for a country code that is not one', async () => {
    serve({ countries: {}, regions: [], pages: {} })
    for (const code of ['', 'us', 'USA', '1A', 'U', 'US haswbstatement:P31=Q5']) {
      expect(await regionArticle('Georgia', code)).toBeNull()
    }
    expect(fetchJson).not.toHaveBeenCalled()
  })

  it("says nothing for a country Wikidata doesn't know", async () => {
    serve({ countries: {}, regions: [], pages: {} })
    expect(await regionArticle('Somewhere', 'XX')).toBeNull()
  })

  it("keeps a quote in the state's name from breaking out of the phrase searched for", async () => {
    serve({ countries: { IN: [india] }, regions: [], pages })
    await regionArticle('Bad" haswbstatement:P31=Q5 "Name\\', 'IN')
    const search = wikidataSearches().find((s) => s?.includes('P300'))!
    expect(search.match(/"/g)).toHaveLength(2)
    expect(search.startsWith('"Bad haswbstatement:P31=Q5 Name" ')).toBe(true)
  })

  it("doesn't link to an article that has gone from Wikipedia", async () => {
    serve({
      countries: { IN: [india] },
      regions: [{ id: 'Q22424', in: ['Q668'], label: 'Punjab', enwiki: 'Punjab (deleted)' }],
      pages,
    })
    expect(await regionArticle('Punjab', 'IN')).toBeNull()
  })
})

describe('an article by its title', () => {
  it('follows a redirect, to its section where it names one', async () => {
    serve({
      countries: {},
      regions: [],
      pages: { 'Pratihara dynasty': { pageid: 1 }, 'Later Kingdom': { pageid: 2 } },
      redirects: {
        'Gurjara-Pratihara Dynasty': { to: 'Pratihara dynasty' },
        'Early Kingdom': { to: 'Later Kingdom', tofragment: 'Early period' },
      },
    })
    expect(await articleByTitle('Gurjara-Pratihara Dynasty')).toMatchObject({
      pageId: 1,
      title: 'Pratihara dynasty',
    })
    expect(await articleByTitle('Early Kingdom')).toMatchObject({
      title: 'Later Kingdom',
      url: 'https://en.wikipedia.org/wiki/Later_Kingdom#Early_period',
    })
  })

  it('is null where there is none', async () => {
    serve({ countries: {}, regions: [], pages: {} })
    expect(await articleByTitle('No such state')).toBeNull()
    expect(await articleByTitle('id:Kesultanan Sambaliung')).toBeNull()
  })
})

describe('articles near a place', () => {
  it('gives each its length, nearest first, leaving out pages without coordinates', async () => {
    serve({
      countries: {},
      regions: [],
      pages: {},
      nearby: [
        { pageid: 10, title: 'Far', lat: 0.05, lon: 0 },
        { pageid: 11, title: 'Near', lat: 0.001, lon: 0 },
        { pageid: 12, title: 'Unplaced' },
        { pageid: 13, title: 'New page', lat: 0.02, lon: 0 },
      ],
      words: { 10: 950, 11: 120, 12: 4000 },
    })
    const articles = await nearbyArticles(0, 0)
    expect(articles.map((a) => [a.title, a.words])).toEqual([
      ['Near', 120],
      ['New page', undefined],
      ['Far', 950],
    ])
    expect(articles[0].distanceKm).toBeCloseTo(0.111, 2)
    // Only the pages shown are counted.
    const counted = fetchJson.mock.calls
      .map(([url]) => new URL(url).searchParams.get('srsearch'))
      .find((s) => s?.startsWith('pageid:'))
    expect(counted).toBe('pageid:10|11|13')
  })

  it('asks for every length in one request, however many articles there are', async () => {
    const nearby = Array.from({ length: 60 }, (_, i) => ({
      pageid: 100 + i,
      title: `P${i}`,
      lat: i / 1000,
      lon: 0,
    }))
    const words = Object.fromEntries(nearby.map((p) => [p.pageid, 500]))
    serve({ countries: {}, regions: [], pages: {}, nearby, words })
    const articles = await nearbyArticles(0, 0)
    expect(articles.length).toBeGreaterThan(0)
    expect(articles.every((a) => a.words === 500)).toBe(true)
    expect(fetchJson).toHaveBeenCalledTimes(2)
  })

  it('makes no length request where there are no articles', async () => {
    serve({ countries: {}, regions: [], pages: {}, nearby: [] })
    expect(await nearbyArticles(10, 10)).toEqual([])
    expect(fetchJson).toHaveBeenCalledTimes(1)
  })
})

it('checks every Wikimedia answer for errors, so none is cached as data', async () => {
  serve({
    countries: { IN: [india] },
    regions: [{ id: 'Q22424', in: ['Q668'], label: 'Punjab', enwiki: 'Punjab, India' }],
    pages,
    nearby: [{ pageid: 1, title: 'A', lat: 0, lon: 0 }],
    words: { 1: 300 },
  })
  await regionArticle('Punjab', 'IN')
  await nearbyArticles(0, 0)
  expect(fetchJson.mock.calls.length).toBeGreaterThanOrEqual(6)
  for (const [, opts] of fetchJson.mock.calls) expect(opts?.check).toBe(checkWikimedia)
})
