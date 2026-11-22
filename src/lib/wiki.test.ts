import { describe, expect, it } from 'vitest'
import { plainText, wikidataArticleUrl } from './wiki'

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
