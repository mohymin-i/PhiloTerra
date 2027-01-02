import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { article, note, VIEW } from './fakeData'
import {
  fitArticle,
  LIMITS,
  newNoteId,
  readArticle,
  readNote,
  storedFields,
  wikidataArticleId,
  wikipediaArticleId,
} from './records'

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => {
  vi.restoreAllMocks()
})

it('names articles after where they come from', () => {
  expect(wikipediaArticleId(52780)).toBe('enwiki-52780')
  expect(wikidataArticleId(762)).toBe('wikidata-Q762')
})

it('gives each new note its own id', () => {
  const ids = new Set(Array.from({ length: 100 }, () => newNoteId(1_700_000_000_000)))
  expect(ids.size).toBe(100)
})

it('stores everything but the id, and reads it back the same', () => {
  const a = article('enwiki-1')
  const fields = storedFields(a)
  expect(fields).not.toHaveProperty('id')
  expect(readArticle('enwiki-1', fields)).toEqual(a)

  const n = note('n1', 'Kyoto')
  expect(readNote('n1', storedFields(n))).toEqual(n)
})

it("leaves out, with a warning, what doesn't read as an article or note", () => {
  const { id: _id, ...fields } = article('a')
  expect(readArticle('a', { ...fields, title: 7 })).toBeNull()
  expect(readArticle('a', { ...fields, view: { ...VIEW, year: 'soon' } })).toBeNull()
  expect(readArticle('a', null)).toBeNull()
  // Planted links and pictures from sites the app never saves from.
  expect(readArticle('a', { ...fields, url: 'https://en.wikipedia.org.evil.example/' })).toBeNull()
  expect(readArticle('a', { ...fields, thumbnail: 'https://evil.example/x.jpg' })).toBeNull()
  expect(
    readNote('n', { text: 'x'.repeat(LIMITS.note + 1), view: VIEW, createdAt: 1, updatedAt: 1 }),
  ).toBeNull()
  expect(console.warn).toHaveBeenCalledTimes(6)
})

it('cuts an over-long title short rather than have it turned away', () => {
  const long = fitArticle({
    ...article('a'),
    title: 'T'.repeat(LIMITS.title + 50),
    thumbnail: `https://upload.wikimedia.org/${'x'.repeat(LIMITS.url)}`,
  })
  expect(long.title).toHaveLength(LIMITS.title)
  expect(long.title.endsWith('…')).toBe(true)
  expect(long.thumbnail).toBeNull()
  expect(fitArticle(article('b'))).toEqual(article('b'))
  const picture = 'https://upload.wikimedia.org/x.jpg'
  expect(fitArticle({ ...article('c'), thumbnail: picture }).thumbnail).toBe(picture)
})
