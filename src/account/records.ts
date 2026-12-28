/**
 * Saved articles and notes as they are stored: ids, size limits (the same
 * ones `firestore.rules` enforces), and reading them back. A stored record
 * that doesn't read as one (edited by hand, or from a later version) is left
 * out with a warning rather than shown with made-up parts.
 */
import type { Note, SavedArticle, SavedView } from './service'

/** Longest values kept; keep these, MOST and the sites below in step with firestore.rules. */
export const LIMITS = {
  title: 500,
  url: 2000,
  description: 1000,
  hash: 2000,
  place: 300,
  note: 20_000,
} as const

/** Most kept per person, and most changes in a day, so that no one uses up what all share. */
export const MOST = { articles: 500, notes: 200, writes: 1000 } as const

/** The only sites articles are saved from (src/lib/wiki.ts), and their pictures' one. */
const ARTICLE_SITES = ['https://en.wikipedia.org/', 'https://www.wikidata.org/']
const PICTURE_SITE = 'https://upload.wikimedia.org/'

const isArticleUrl = (v: unknown): v is string =>
  isString(v, LIMITS.url) && ARTICLE_SITES.some((site) => v.startsWith(site))
const isPicture = (v: unknown): v is string => isString(v, LIMITS.url) && v.startsWith(PICTURE_SITE)

/** An article from English Wikipedia's search, by its page id. */
export const wikipediaArticleId = (pageId: number) => `enwiki-${pageId}`

/** An article reached through its Wikidata item (people, events). */
export const wikidataArticleId = (qid: number) => `wikidata-Q${qid}`

/** A new note's id: its time, then letters enough that two devices won't pick the same. */
export function newNoteId(now = Date.now()): string {
  const random = crypto.getRandomValues(new Uint32Array(2))
  return `${now.toString(36)}-${[...random].map((n) => n.toString(36)).join('')}`
}

const isString = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max
const isTime = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null

const isOptional = (v: unknown, max: number): v is string | null => v === null || isString(v, max)

function readView(v: unknown): SavedView | null {
  if (!isRecord(v) || !isString(v.hash, LIMITS.hash) || !isTime(v.year)) return null
  if (!isOptional(v.place, LIMITS.place)) return null
  return { hash: v.hash, place: v.place, year: v.year }
}

/** A stored article, or null (with a warning) if it isn't one. */
export function readArticle(id: string, data: unknown): SavedArticle | null {
  const view = isRecord(data) ? readView(data.view) : null
  if (
    !isRecord(data) ||
    !view ||
    !isString(data.title, LIMITS.title) ||
    !isArticleUrl(data.url) ||
    !isOptional(data.description, LIMITS.description) ||
    !(data.thumbnail === null || isPicture(data.thumbnail)) ||
    !isTime(data.savedAt)
  ) {
    console.warn(`PhiloTerra: skipped saved article ${id}, which can't be read`, data)
    return null
  }
  return {
    id,
    title: data.title,
    url: data.url,
    description: data.description,
    thumbnail: data.thumbnail,
    view,
    savedAt: data.savedAt,
  }
}

/** A stored note, or null (with a warning) if it isn't one. */
export function readNote(id: string, data: unknown): Note | null {
  const view = isRecord(data) ? readView(data.view) : null
  if (
    !isRecord(data) ||
    !view ||
    !isString(data.text, LIMITS.note) ||
    !isTime(data.createdAt) ||
    !isTime(data.updatedAt)
  ) {
    console.warn(`PhiloTerra: skipped note ${id}, which can't be read`, data)
    return null
  }
  return { id, text: data.text, view, createdAt: data.createdAt, updatedAt: data.updatedAt }
}

/** Text cut to `max` characters, ending in "…" where it was cut. */
const clip = (text: string, max: number) =>
  text.length <= max ? text : `${text.slice(0, max - 1)}…`

/** A view within the limits: a long place name is cut short. */
export const fitView = (view: SavedView): SavedView =>
  view.place === null ? view : { ...view, place: clip(view.place, LIMITS.place) }

/**
 * An article within the limits, so it isn't turned away: a long title or
 * description is cut short, and a thumbnail address that is over-long or from
 * another site left out (without its picture it is still the article). Its own address is kept whole.
 */
export const fitArticle = (article: SavedArticle): SavedArticle => ({
  ...article,
  title: clip(article.title, LIMITS.title),
  description: article.description === null ? null : clip(article.description, LIMITS.description),
  thumbnail: isPicture(article.thumbnail) ? article.thumbnail : null,
  view: fitView(article.view),
})

/** A record's stored fields: everything but its id, which names the document. */
export function storedFields<T extends { id: string }>(record: T): Omit<T, 'id'> {
  const fields: Partial<T> = { ...record }
  delete fields.id
  return fields as Omit<T, 'id'>
}
