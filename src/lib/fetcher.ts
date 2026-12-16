/**
 * Shared fetch wrapper for every data source. It keeps API usage (and cost)
 * down with:
 *  - an in-memory cache plus a persistent IndexedDB cache with a TTL per call
 *  - de-duplication of identical requests already in flight
 *  - a minimum interval per host, to respect free APIs' fair-use limits
 *  - the Api-User-Agent header that Wikimedia asks clients to send
 */
import {
  clear as idbClear,
  createStore,
  delMany,
  entries,
  get as idbGet,
  keys,
  set as idbSet,
} from 'idb-keyval'

export interface CacheEntry {
  expires: number
  data: unknown
}

export interface PersistentCache {
  get(key: string): Promise<CacheEntry | undefined>
  set(key: string, entry: CacheEntry): Promise<void>
  /**
   * Remove the entries `isStale` picks (so on-device storage doesn't grow
   * forever), judged by key and expiry time (undefined if unknown) alone, so
   * tidying never has to load the responses themselves.
   */
  prune?(isStale: (key: string, expires: number | undefined) => boolean): Promise<void>
  /** Remove every entry (Settings › Clear stored data). */
  clear?(): Promise<void>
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

/** A request that got no complete answer in time (a stalled connection). */
export class FetchTimeout extends Error {
  readonly url: string
  constructor(url: string, ms: number) {
    super(`No answer within ${Math.round(ms / 1000)} s: ${url}`)
    this.url = url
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
  /**
   * Throws if a response that parsed is still a failure (APIs that answer
   * errors with HTTP 200, as Wikimedia's do), so it is neither cached nor
   * returned. A failure the server calls temporary is asked again once.
   */
  check?: (data: unknown) => void
}

/** A service's own report, in a successful HTTP response, that it failed. */
export class ServiceError extends Error {
  /** The service is overloaded: asking again shortly may work. */
  readonly transient: boolean

  constructor(message: string, transient = false) {
    super(message)
    this.name = 'ServiceError'
    this.transient = transient
  }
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
  /** How long a request may wait for its response, or for more of its body, before it counts as stalled. */
  timeoutMs?: number
  /** How long a read from the on-device cache may take before the network is asked instead. */
  cacheReadTimeoutMs?: number
}

/** A dropped or stalled connection, or a server that is overloaded or rate-limiting: worth one more try. */
function isTransient(error: unknown): boolean {
  return (
    error instanceof TypeError ||
    error instanceof FetchTimeout ||
    (error instanceof FetchError && (error.status >= 500 || error.status === 429)) ||
    (error instanceof ServiceError && error.transient)
  )
}

/**
 * A response's bytes, however long they take, as long as they keep coming:
 * waiting `ms` for the response, or for the next part of its body, fails as
 * a FetchTimeout and stops the request. A stalled connection would otherwise
 * leave a panel loading forever, and since requests are shared while in
 * flight, "Try again" would wait on the same stalled one. A total time limit
 * would instead fail big files, or any request queued behind others, on a
 * slow connection that is still delivering.
 */
async function download(
  fetchImpl: typeof fetch,
  url: string,
  init: RequestInit,
  ms: number,
): Promise<ArrayBuffer> {
  const controller = new AbortController()
  const inTime = <T>(step: Promise<T>) =>
    new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        const error = new FetchTimeout(url, ms)
        controller.abort(error)
        reject(error)
      }, ms)
      step.then(resolve, reject).finally(() => clearTimeout(timer))
    })
  const res = await inTime(fetchImpl(url, { ...init, signal: controller.signal }))
  if (!res.ok) throw await failure(url, res)
  if (!res.body) return inTime(res.arrayBuffer())
  const reader = res.body.getReader()
  const parts: Uint8Array[] = []
  let size = 0
  for (let part = await inTime(reader.read()); !part.done; part = await inTime(reader.read())) {
    parts.push(part.value)
    size += part.value.length
  }
  const whole = new Uint8Array(size)
  let at = 0
  for (const part of parts) {
    whole.set(part, at)
    at += part.length
  }
  return whole.buffer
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
    // Expiry times by key, apart from the responses: reading every response
    // back (a borders snapshot takes ~30 ms) just to check its date froze the
    // page for a second or more once a few were stored.
    const expiry = createStore('philoterra-cache-expiry', 'expires')
    return {
      get: (key) => idbGet<CacheEntry>(key, store),
      set: async (key, entry) => {
        await idbSet(key, entry, store)
        await idbSet(key, entry.expires, expiry)
      },
      prune: async (isStale) => {
        const [stored, dates] = await Promise.all([
          keys<string>(store),
          entries<string, number>(expiry),
        ])
        const when = new Map(dates)
        // No date: stored by an older version, or a write cut short. Stale either way.
        const stale = stored.filter((k) => isStale(k, when.get(k)))
        const present = new Set(stored)
        const orphans = dates.map(([k]) => k).filter((k) => !present.has(k))
        if (stale.length) await delMany(stale, store)
        if (stale.length || orphans.length) await delMany([...stale, ...orphans], expiry)
      },
      clear: async () => {
        await Promise.all([idbClear(store), idbClear(expiry)])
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
  const timeoutMs = deps.timeoutMs ?? 15_000
  const cacheReadTimeoutMs = deps.cacheReadTimeoutMs ?? 2000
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
    if (!persistent) return undefined
    // A slow or stuck IndexedDB (busy disk, browser bugs) mustn't hold up the network.
    let timer: ReturnType<typeof setTimeout> | undefined
    const slow = new Promise<'slow'>((resolve) => {
      timer = setTimeout(() => resolve('slow'), cacheReadTimeoutMs)
    })
    try {
      const entry = await Promise.race([persistent.get(key), slow])
      if (entry !== 'slow') return entry
      cacheTrouble('read', new Error(`no answer within ${cacheReadTimeoutMs} ms`))
      return undefined
    } catch (e) {
      cacheTrouble('read', e)
      return undefined
    } finally {
      clearTimeout(timer)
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
      const bytes = await download(fetchImpl, url, { ...opts.init, headers }, timeoutMs)
      const parsed: unknown = JSON.parse(new TextDecoder().decode(bytes))
      opts.check?.(parsed)
      return parsed as T
    }
    // Free services drop the odd request; one quiet retry saves a "Try again".
    const data = await request().catch(async (e: unknown) => {
      if (!isTransient(e)) throw e
      await new Promise((r) => setTimeout(r, retryDelayMs))
      return request()
    })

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
    const isStale = (key: string, expires: number | undefined) => {
      if (expires === undefined || expires <= t) return true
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

  /**
   * Fetches a binary file (an image, a grid) whole, failing on HTTP errors.
   * These skip the JSON caches above; the browser's HTTP cache keeps them.
   * Like JSON, a download only fails when it stalls (see `download`), and is
   * then tried once more.
   */
  function fetchFile(url: string): Promise<ArrayBuffer> {
    const attempt = () => download(fetchImpl, url, {}, timeoutMs)
    return attempt().catch(async (e: unknown) => {
      if (!isTransient(e)) throw e
      await new Promise((r) => setTimeout(r, retryDelayMs))
      return attempt()
    })
  }

  /**
   * Forget every stored response, in memory and on the device; requests in
   * flight still finish. Rejects if the device's storage refuses.
   */
  async function clear(): Promise<void> {
    memory.clear()
    await persistent?.clear?.()
  }

  return { fetchJson, fetchFile, prune, clear }
}

const shared = createFetcher()
export const { fetchJson, fetchFile, clear: clearCache } = shared

// Tidy on-device storage once per session, when the browser is idle.
if (typeof window !== 'undefined') {
  const idle = window.requestIdleCallback ?? ((cb: () => void) => setTimeout(cb, 1))
  setTimeout(() => idle(() => void shared.prune()), 15_000)
}
