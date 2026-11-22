/**
 * Shared fetch wrapper for every data source. It keeps API usage (and cost)
 * down with:
 *  - an in-memory cache plus a persistent IndexedDB cache with a TTL per call
 *  - de-duplication of identical requests already in flight
 *  - a minimum interval per host, to respect free APIs' fair-use limits
 *  - the Api-User-Agent header that Wikimedia asks clients to send
 */
import { createStore, get as idbGet, set as idbSet } from 'idb-keyval'

export interface CacheEntry {
  expires: number
  data: unknown
}

export interface PersistentCache {
  get(key: string): Promise<CacheEntry | undefined>
  set(key: string, entry: CacheEntry): Promise<void>
}

export class FetchError extends Error {
  readonly status: number
  readonly url: string
  constructor(url: string, status: number) {
    super(`Request failed (${status}): ${url}`)
    this.status = status
    this.url = url
  }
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
}

function idbCache(): PersistentCache | null {
  try {
    if (typeof indexedDB === 'undefined') return null
    const store = createStore('philoterra-cache', 'responses')
    return {
      get: (key) => idbGet<CacheEntry>(key, store),
      set: (key, entry) => idbSet(key, entry, store),
    }
  } catch {
    return null
  }
}

export function createFetcher(deps: FetcherDeps = {}) {
  const fetchImpl = deps.fetchImpl ?? ((...args: Parameters<typeof fetch>) => fetch(...args))
  const persistent = deps.cache === undefined ? idbCache() : deps.cache
  const now = deps.now ?? Date.now
  const intervals = deps.hostIntervals ?? DEFAULT_HOST_INTERVALS

  const memory = new Map<string, CacheEntry>()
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
    } catch {
      return undefined
    }
  }

  async function load<T>(url: string, opts: FetchOptions): Promise<T> {
    const ttl = opts.ttlMs ?? DAY
    const stored = await readPersistent(url)
    if (stored && stored.expires > now()) {
      memory.set(url, stored)
      return stored.data as T
    }

    const host = new URL(url).hostname
    await waitForSlot(host)

    const headers = new Headers(opts.init?.headers)
    if (WIKIMEDIA_HOST.test(host)) headers.set('Api-User-Agent', USER_AGENT)
    const res = await fetchImpl(url, { ...opts.init, headers })
    if (!res.ok) throw new FetchError(url, res.status)
    const data = (await res.json()) as T

    const entry = { expires: now() + ttl, data }
    memory.set(url, entry)
    persistent?.set(url, entry).catch(() => {})
    return data
  }

  /** Fetches JSON through the caches and rate limiter. */
  function fetchJson<T>(url: string, opts: FetchOptions = {}): Promise<T> {
    const cached = memory.get(url)
    if (cached && cached.expires > now()) return Promise.resolve(cached.data as T)

    const pending = inFlight.get(url)
    if (pending) return pending as Promise<T>

    const p = load<T>(url, opts).finally(() => inFlight.delete(url))
    inFlight.set(url, p)
    return p
  }

  return { fetchJson }
}

export const { fetchJson } = createFetcher()
