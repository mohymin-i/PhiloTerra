import { describe, expect, it } from 'vitest'
import { ServiceError } from './fetcher'
import {
  checkWikimedia,
  chooseNearby,
  isCalled,
  sameName,
  natureCandidates,
  pickNatureLinks,
  plainText,
  wikidataArticleUrl,
  type Article,
} from './wiki'
// Real API answers (2026-11) for the candidate titles of two places.
import fixture from './nature.fixture.json'

describe('wiki helpers', () => {
  it('strips HTML from Commons metadata', () => {
    expect(plainText('<a href="//commons.wikimedia.org/wiki/User:X">Jane &amp; Co</a>')).toBe(
      'Jane & Co',
    )
    expect(plainText('  <span></span> ')).toBeUndefined()
    expect(plainText(undefined)).toBeUndefined()
  })

  it('links Wikidata items to their article', () => {
    expect(wikidataArticleUrl(762)).toBe(
      'https://www.wikidata.org/wiki/Special:GoToLinkedPage/enwiki/Q762',
    )
  })
})

describe('geology, flora and fauna articles', () => {
  it('tries each topic for each area, with and without "the"', () => {
    const titles = natureCandidates(['Kenya', undefined, 'Kenya', 'Bad|Name']).map((c) => c.title)
    expect(titles).toEqual([
      'Geology of Kenya',
      'Geology of the Kenya',
      'Flora of Kenya',
      'Flora of the Kenya',
      'Fauna of Kenya',
      'Fauna of the Kenya',
      'Wildlife of Kenya',
      'Wildlife of the Kenya',
    ])
    const many = Array.from({ length: 10 }, (_, i) => `Area ${i}`)
    expect(natureCandidates(many)).toHaveLength(50)
  })

  it('follows redirects and keeps the most specific area first', () => {
    const areas = ['Los Angeles', 'California', 'United States', 'United States']
    const links = pickNatureLinks(natureCandidates(areas), fixture.losAngeles)
    expect(links.map((l) => [l.topic, l.label])).toEqual([
      ['geology', 'Geology and geological history of California'],
      ['flora', 'List of California native plants'],
      ['fauna', 'Fauna of California'],
      ['geology', 'Geology of the United States'],
      ['flora', 'Flora of the United States'],
      ['fauna', 'Fauna of the United States'],
    ])
  })

  it('links to a section when a redirect points to one, and skips missing topics', () => {
    const areas = ['Nairobi', 'Nairobi County', 'Kenya', 'Kenya']
    expect(pickNatureLinks(natureCandidates(areas), fixture.nairobi)).toEqual([
      {
        topic: 'geology',
        label: 'Geography of Kenya § Geology',
        url: 'https://en.wikipedia.org/wiki/Geography_of_Kenya#Geology',
      },
      {
        topic: 'fauna',
        label: 'Wildlife of Kenya',
        url: 'https://en.wikipedia.org/wiki/Wildlife_of_Kenya',
      },
    ])
  })

  it("ignores redirects to the area's own article", () => {
    const res = {
      query: {
        redirects: [{ from: 'Flora of Monaco', to: 'Monaco' }],
        pages: [{ title: 'Monaco' }],
      },
    }
    expect(pickNatureLinks(natureCandidates(['Monaco']), res)).toEqual([])
  })
})

describe('nearby articles', () => {
  const article = (pageId: number, words?: number): Article => ({
    pageId,
    title: `Page ${pageId}`,
    url: `https://en.wikipedia.org/?curid=${pageId}`,
    lat: 0,
    lon: 0,
    distanceKm: pageId,
    words,
  })

  it('recommends the two nearest articles of 200 words or more, and sets the stubs apart', () => {
    const articles = [
      article(1, 150),
      article(2, 800),
      article(3, 199),
      article(4, 200),
      article(5, 5000),
    ]
    const { recommended, more, short } = chooseNearby(articles)
    expect(recommended.map((a) => a.pageId)).toEqual([2, 4])
    expect(more.map((a) => a.pageId)).toEqual([5])
    expect(short.map((a) => a.pageId)).toEqual([1, 3])
  })

  it('recommends none when every article is a stub, and counts an empty page as one', () => {
    const { recommended, more, short } = chooseNearby([article(1, 0), article(2, 199)])
    expect(recommended).toEqual([])
    expect(more).toEqual([])
    expect(short.map((a) => a.pageId)).toEqual([1, 2])
  })

  it('keeps every article in exactly one list, in the order given', () => {
    const articles = [3, 900, undefined, 10, 400, 250, 199, 200, 7000].map((w, i) => article(i, w))
    const { recommended, more, short } = chooseNearby(articles, [4])
    const ids = (list: Article[]) => list.map((a) => a.pageId)
    const all = [...ids(recommended), ...ids(more), ...ids(short)]
    expect(all.sort()).toEqual([0, 1, 2, 3, 5, 6, 7, 8])
    for (const list of [recommended, more, short]) {
      expect(ids(list)).toEqual([...ids(list)].sort((a, b) => a - b))
    }
  })

  it('keeps an article of unknown length, and leaves out the one shown above', () => {
    const { recommended, short } = chooseNearby([article(1), article(2, 900), article(3, 50)], [2])
    expect(recommended.map((a) => a.pageId)).toEqual([1])
    expect(short.map((a) => a.pageId)).toEqual([3])
  })
})

describe('the region article', () => {
  it('counts names as the same only when they are, marks aside', () => {
    expect(sameName('São Paulo', 'Sao Paulo')).toBe(true)
    expect(sameName("Hawke's Bay", 'Hawke’s Bay')).toBe(true)
    expect(sameName('Kuyavian–Pomeranian', 'kuyavian-pomeranian')).toBe(true)
    expect(sameName(' New  York ', 'New York')).toBe(true)
    expect(sameName('Punjab', 'East Punjab')).toBe(false)
    expect(sameName('Georgia', 'Georgia (U.S. state)')).toBe(false)
    expect(sameName('Niger', 'Nigeria')).toBe(false)
  })

  it('takes an item only if it is called by the name, accents and case aside', () => {
    const iledefrance = { labels: { en: { value: 'Île-de-France' } } }
    expect(isCalled(iledefrance, 'Ile-de-France')).toBe(true)
    expect(isCalled(iledefrance, 'Paris')).toBe(false)
    const tibet = {
      labels: { en: { value: 'Tibet Autonomous Region' } },
      aliases: { en: [{ value: 'Xizang Autonomous Region' }] },
    }
    expect(isCalled(tibet, 'Xizang  autonomous region')).toBe(true)
    // Wikidata is moving names that are the same in every language to "mul".
    expect(isCalled({ labels: { mul: { value: 'Bavaria' } } }, 'Bavaria')).toBe(true)
  })
})

describe('Wikimedia API errors', () => {
  it('throws errors given in a successful answer, busy ones as worth retrying', () => {
    expect(() => checkWikimedia({ query: {} })).not.toThrow()
    const busy = () =>
      checkWikimedia({ error: { code: 'cirrussearch-too-busy-error', info: 'Busy' } })
    expect(busy).toThrow(ServiceError)
    expect(busy).toThrow(expect.objectContaining({ transient: true }))
    expect(() => checkWikimedia({ error: { code: 'badvalue' } })).toThrow(
      expect.objectContaining({ transient: false }),
    )
  })
})
