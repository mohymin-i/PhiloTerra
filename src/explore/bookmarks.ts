/**
 * Saved views. A view is fully described by the URL hash (see
 * src/state/url.ts), so a bookmark is a name plus that hash. Stored on this
 * device only.
 */
import { readJson, writeJson } from '../lib/storage'

export interface Bookmark {
  id: string
  name: string
  hash: string
  created: number
}

const KEY = 'philoterra.bookmarks.v1'

export function loadBookmarks(): Bookmark[] {
  const list = readJson<unknown>(KEY, [])
  return Array.isArray(list)
    ? list.filter(
        (b): b is Bookmark =>
          !!b && typeof b === 'object' && typeof b.hash === 'string' && typeof b.name === 'string',
      )
    : []
}

export function addBookmark(
  list: Bookmark[],
  name: string,
  hash: string,
  now = Date.now(),
): Bookmark[] {
  const b: Bookmark = {
    id: `${now.toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    name,
    hash,
    created: now,
  }
  return [b, ...list.filter((x) => x.hash !== hash)].slice(0, 100)
}

export function removeBookmark(list: Bookmark[], id: string): Bookmark[] {
  return list.filter((b) => b.id !== id)
}

/** Persist; returns false if this device won't store data (e.g. private mode). */
export function saveBookmarks(list: Bookmark[]): boolean {
  return writeJson(KEY, list)
}

/** Full shareable URL for a hash. */
export function shareUrl(hash: string): string {
  const u = new URL(window.location.href)
  u.hash = hash
  return u.href
}
