import { describe, expect, it } from 'vitest'
import { natureCandidates, pickNatureLinks, plainText, wikidataArticleUrl } from './wiki'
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
