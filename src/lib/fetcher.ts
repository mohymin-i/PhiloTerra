/**
 * Shared fetch wrapper for every data source. It keeps API usage (and cost)
 * down with:
 *  - an in-memory cache plus a persistent IndexedDB cache with a TTL per call
 *  - de-duplication of identical requests already in flight
 *  - a minimum interval per host, to respect free APIs' fair-use limits
 *  - the Api-User-Agent header that Wikimedia asks clients to send
 */
import { createStore, delMany, entries, get as idbGet, set as idbSet } from 'idb-keyval'

export interface CacheEntry {
  expires: number
  data: unknown
}

export interface PersistentCache {
  get(key: string): Promise<CacheEntry | undefined>
  set(key: string, entry: CacheEntry): Promise<void>
  /** Remove the entries `isStale` picks (so on-device storage doesn't grow forever). */
  prune?(isStale: (key: string, entry: CacheEntry | undefined) => boolean): Promise<void>
}

/**
 * Entries kept in memory. Some responses are large once parsed (a borders
 * snapshot is several MB), so the least recently used are dropped beyond
 * this; they are still in IndexedDB.
 */
export const MEMORY_ENTRIES = 80

export class FetchError extends Error {
  readonly status: number
  readonly url: string
  /** The response body (some APIs explain the failure there), cut to 500 characters. */
  readonly body: string
  constructor(url: string, status: number, body = '') {
    super(`Request failed (${status}): ${url}`)
    this.status = status
    this.url = url
    this.body = body.slice(0, 500)
  }
}

/** A FetchError for a failed response, with its body when it can be read. */
async function failure(url: string, res: Response): Promise<FetchError> {
  // The body only explains the failure, which is reported either way.
  const body = await res.text().catch((e: unknown) => `(body unreadable: ${String(e)})`)
  return new FetchError(url, res.status, body)
}

export interface FetchOptions {
  /** How long a response stays valid. Defaults to one day. */
  ttlMs?: number
  init?: RequestInit
}

export const MINUTE = 60_000
export const HOUR = 60 * MINUTE
export const DAY = 24 * HOUR

/** Minimum milliseconds between requests to each host (fair-use policies). */
export const DEFAULT_HOST_INTERVALS: Record<string, number> = {
  'nominatim.openstreetmap.org': 1000,
  'photon.komoot.io': 300,
  'query.wikidata.org': 500,
  'api.inaturalist.org': 1000,
  'celestrak.org': 2000,
}

const WIKIMEDIA_HOST = /(^|\.)(wikipedia|wikimedia|wikidata)\.org$/
const USER_AGENT = 'PhiloTerra/0.1 (personal non-commercial globe explorer)'

interface FetcherDeps {
  fetchImpl?: typeof fetch
  cache?: PersistentCache | null
  now?: () => number
  hostIntervals?: Record<string, number>
  /** The app's own origin; its files skip IndexedDB (see `persists`). */
  appOrigin?: string | null
  /** Pause before retrying a transient failure. */
  retryDelayMs?: number
}

/** A dropped connection, or a server that is overloaded or rate-limiting: worth one more try. */
function isTransient(error: unknown): boolean {
  return (
    error instanceof TypeError ||
    (error instanceof FetchError && (error.status >= 500 || error.status === 429))
  )
}

const warned = new Set<string>()

/**
 * The on-device cache only saves requests; when it fails (private browsing,
 * a full disk) the app carries on from the network, and says why once.
 */
function cacheTrouble(what: string, error: unknown) {
  if (warned.has(what)) return
  warned.add(what)
  console.warn(`PhiloTerra: couldn't ${what} the on-device cache; using the network.`, error)
}

function idbCache(): PersistentCache | null {
  try {
    if (typeof indexedDB === 'undefined') return null
    const store = createStore('philoterra-cache', 'responses')
    return {
      get: (key) => idbGet<CacheEntry>(key, store),
      set: (key, entry) => idbSet(key, entry, store),
      prune: async (isStale) => {
        const all = await entries<string, CacheEntry>(store)
        const stale = all.filter(([k, e]) => isStale(k, e)).map(([k]) => k)
        if (stale.length) await delMany(stale, store)
      },
    }
  } catch (e) {
    cacheTrouble('open', e)
    return null
  }
}

export function createFetcher(deps: FetcherDeps = {}) {
  const fetchImpl = deps.fetchImpl ?? ((...args: Parameters<typeof fetch>) => fetch(...args))
  const persistent = deps.cache === undefined ? idbCache() : deps.cache
  const now = deps.now ?? Date.now
  const intervals = deps.hostIntervals ?? DEFAULT_HOST_INTERVALS
  const retryDelayMs = deps.retryDelayMs ?? 1000
  const appOrigin =
    deps.appOrigin === undefined
      ? typeof location === 'undefined'
        ? null
        : location.origin
      : deps.appOrigin

  /**
   * The app's own files (public/data) are left to the browser's HTTP cache,
   * which revalidates them, so a rebuilt dataset reaches users at once;
   * IndexedDB would keep serving the old copy until its TTL ran out.
   */
  function persists(url: string): boolean {
    return new URL(url).origin !== appOrigin
  }

  // A Map keeps insertion order, so re-inserting on use makes it an LRU.
  const memory = new Map<string, CacheEntry>()
  function remember(url: string, entry: CacheEntry) {
    memory.delete(url)
    memory.set(url, entry)
    if (memory.size > MEMORY_ENTRIES) memory.delete(memory.keys().next().value!)
  }
  const inFlight = new Map<string, Promise<unknown>>()
  const nextSlot = new Map<string, number>()

  async function waitForSlot(host: string): Promise<void> {
    const interval = intervals[host]
    if (!interval) return
    const t = now()
    const slot = Math.max(t, nextSlot.get(host) ?? 0)
    nextSlot.set(host, slot + interval)
    if (slot > t) await new Promise((r) => setTimeout(r, slot - t))
  }

  async function readPersistent(key: string): Promise<CacheEntry | undefined> {
    try {
      return await persistent?.get(key)
    } catch (e) {
      cacheTrouble('read', e)
      return undefined
    }
  }

  async function load<T>(url: string, opts: FetchOptions): Promise<T> {
    const ttl = opts.ttlMs ?? DAY
    const persist = persists(url)
    const stored = persist ? await readPersistent(url) : undefined
    if (stored && stored.expires > now()) {
      remember(url, stored)
      return stored.data as T
    }

    const host = new URL(url).hostname
    const headers = new Headers(opts.init?.headers)
    if (WIKIMEDIA_HOST.test(host)) headers.set('Api-User-Agent', USER_AGENT)
    const request = async () => {
      await waitForSlot(host)
      const res = await fetchImpl(url, { ...opts.init, headers })
      if (!res.ok) throw await failure(url, res)
      return res
    }
    // Free services drop the odd request; one quiet retry saves a "Try again".
    const res = await request().catch(async (e: unknown) => {
      if (!isTransient(e)) throw e
      await new Promise((r) => setTimeout(r, retryDelayMs))
      return request()
    })
    const data = (await res.json()) as T

    const entry = { expires: now() + ttl, data }
    remember(url, entry)
    if (persist) persistent?.set(url, entry).catch((e: unknown) => cacheTrouble('write to', e))
    return data
  }

  /** Fetches JSON through the caches and rate limiter. */
  function fetchJson<T>(url: string, opts: FetchOptions = {}): Promise<T> {
    const cached = memory.get(url)
    if (cached && cached.expires > now()) {
      remember(url, cached)
      return Promise.resolve(cached.data as T)
    }

    const pending = inFlight.get(url)
    if (pending) return pending as Promise<T>

    const p = load<T>(url, opts).finally(() => inFlight.delete(url))
    inFlight.set(url, p)
    return p
  }

  /** Drop expired entries from on-device storage, and app files stored by older versions. */
  function prune(): Promise<void> {
    const t = now()
    const isStale = (key: string, e: CacheEntry | undefined) => {
      if (!e || e.expires <= t) return true
      try {
        return !persists(key)
      } catch {
        return true // not a URL: nothing this version would read
      }
    }
    return (
      persistent?.prune?.(isStale).catch((e: unknown) => cacheTrouble('tidy', e)) ??
      Promise.resolve()
    )
  }

  return { fetchJson, prune }
}

const shared = createFetcher()
export const { fetchJson } = shared

/**
 * Fetches a binary file (an image, a grid) and fails on HTTP errors. These
 * skip the JSON caches above; the browser's HTTP cache keeps them.
 */
export async function fetchFile(url: string): Promise<Response> {
  const res = await fetch(url)
  if (!res.ok) throw await failure(url, res)
  return res
}

// Tidy on-device storage once per session, when the browser is idle.
if (typeof window !== 'undefined') {
  const idle = window.requestIdleCallback ?? ((cb: () => void) => setTimeout(cb, 1))
  setTimeout(() => idle(() => void shared.prune()), 15_000)
}
