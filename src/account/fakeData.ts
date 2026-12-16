/**
 * For tests: an account's saved articles and notes kept in memory, each
 * call a spy, in place of Firestore.
 */
import { vi } from 'vitest'
import type { AccountData, Note, SavedArticle, SavedView } from './service'

export const VIEW: SavedView = {
  hash: '#v=35.0116,135.7681,10.00&p=35.01160,135.76810&t=1582.000000&l=wikipedia',
  place: 'Kyoto',
  year: 1582,
}

export const article = (id: string, savedAt = 1): SavedArticle => ({
  id,
  title: `Article ${id}`,
  url: `https://en.wikipedia.org/wiki/${id}`,
  description: null,
  thumbnail: null,
  view: VIEW,
  savedAt,
})

export const note = (id: string, text: string, createdAt = 1): Note => ({
  id,
  text,
  view: VIEW,
  createdAt,
  updatedAt: createdAt,
})

export function fakeData(articles: SavedArticle[] = [], notes: Note[] = []) {
  const stored = {
    articles: new Map(articles.map((a) => [a.id, a])),
    notes: new Map(notes.map((n) => [n.id, n])),
  }
  const data = {
    articles: vi.fn(async () => [...stored.articles.values()]),
    putArticle: vi.fn(async (a: SavedArticle) => {
      stored.articles.set(a.id, a)
    }),
    deleteArticle: vi.fn(async (id: string) => {
      stored.articles.delete(id)
    }),
    notes: vi.fn(async () => [...stored.notes.values()]),
    putNote: vi.fn(async (n: Note) => {
      stored.notes.set(n.id, n)
    }),
    deleteNote: vi.fn(async (id: string) => {
      stored.notes.delete(id)
    }),
  } satisfies AccountData
  return { data, stored }
}
