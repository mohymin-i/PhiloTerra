import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  createFetcher,
  FetchError,
  FetchTimeout,
  ServiceError,
  type CacheEntry,
  type PersistentCache,
} from './fetcher'

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status })
}

function memoryCache(): PersistentCache & { entries: Map<string, CacheEntry> } {
  const entries = new Map<string, CacheEntry>()
  return {
    entries,
    get: async (k) => entries.get(k),
    set: async (k, e) => void entries.set(k, e),
  }
}

afterEach(() => {
  vi.useRealTimers()
})

describe('fetcher', () => {
  it('caches responses in memory', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ a: 1 }))
    const { fetchJson } = createFetcher({ fetchImpl, cache: null })
    expect(await fetchJson('https://example.com/x')).toEqual({ a: 1 })
    expect(await fetchJson('https://example.com/x')).toEqual({ a: 1 })
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })

  it('de-duplicates concurrent requests', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ a: 1 }))
    const { fetchJson } = createFetcher({ fetchImpl, cache: null })
    await Promise.all([fetchJson('https://example.com/x'), fetchJson('https://example.com/x')])
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })

  it('refetches after the TTL expires', async () => {
    let t = 0
    const fetchImpl = vi.fn(async () => jsonResponse({ t }))
    const { fetchJson } = createFetcher({ fetchImpl, cache: null, now: () => t })
    await fetchJson('https://example.com/x', { ttlMs: 1000 })
    t = 999
    await fetchJson('https://example.com/x', { ttlMs: 1000 })
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    t = 1001
    await fetchJson('https://example.com/x', { ttlMs: 1000 })
    expect(fetchImpl).toHaveBeenCalledTimes(2)
  })

  it('serves from the persistent cache across fetcher instances', async () => {
    const cache = memoryCache()
    const fetchImpl = vi.fn(async () => jsonResponse({ a: 1 }))
    await createFetcher({ fetchImpl, cache }).fetchJson('https://example.com/x')
    await new Promise((r) => setTimeout(r, 0))
    const second = createFetcher({ fetchImpl, cache })
    expect(await second.fetchJson('https://example.com/x')).toEqual({ a: 1 })
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })

  it("leaves the app's own files to the HTTP cache, so rebuilt data shows at once", async () => {
    const app = 'https://app.example'
    const url = `${app}/data/climate/index.json`
    const cache = memoryCache()
    cache.entries.set(url, { expires: Infinity, data: { v: 'old' } })
    const fetchImpl = vi.fn(async () => jsonResponse({ v: 'new' }))
    expect(await createFetcher({ fetchImpl, cache, appOrigin: app }).fetchJson(url)).toEqual({
      v: 'new',
    })
    await new Promise((r) => setTimeout(r, 0))
    expect(cache.entries.get(url)?.data).toEqual({ v: 'old' }) // never written either
  })

  it('spaces out requests to rate-limited hosts', async () => {
    vi.useFakeTimers()
    const calls: number[] = []
    const fetchImpl = vi.fn(async () => {
      calls.push(Date.now())
      return jsonResponse({})
    })
    const { fetchJson } = createFetcher({
      fetchImpl,
      cache: null,
      hostIntervals: { 'slow.example': 1000 },
    })
    const all = Promise.all([1, 2, 3].map((i) => fetchJson(`https://slow.example/${i}`)))
    await vi.advanceTimersByTimeAsync(2500)
    await all
    expect(calls).toHaveLength(3)
    expect(calls[1] - calls[0]).toBeGreaterThanOrEqual(1000)
    expect(calls[2] - calls[1]).toBeGreaterThanOrEqual(1000)
  })

  it('sends Api-User-Agent to Wikimedia hosts only', async () => {
    const fetchImpl = vi.fn(async (..._args: Parameters<typeof fetch>) => jsonResponse({}))
    const { fetchJson } = createFetcher({ fetchImpl, cache: null })
    await fetchJson('https://en.wikipedia.org/w/api.php?x=1')
    await fetchJson('https://example.com/y')
    const headers = (i: number) => new Headers(fetchImpl.mock.calls[i][1]?.headers)
    expect(headers(0).get('Api-User-Agent')).toMatch(/PhiloTerra/)
    expect(headers(1).get('Api-User-Agent')).toBeNull()
  })

  it('throws FetchError on HTTP errors and does not cache them', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ reason: 'busy' }, 503))
      .mockResolvedValueOnce(jsonResponse({ reason: 'busy' }, 503))
      .mockResolvedValueOnce(jsonResponse({ ok: true }))
    const { fetchJson } = createFetcher({ fetchImpl, cache: null, retryDelayMs: 0 })
    const error = await fetchJson('https://example.com/x').catch((e: unknown) => e)
    expect(error).toBeInstanceOf(FetchError)
    expect((error as FetchError).body).toContain('busy')
    expect(await fetchJson('https://example.com/x')).toEqual({ ok: true })
  })
})

describe('fetcher retries', () => {
  it('retries a dropped connection or an overloaded server once', async () => {
    const fetchImpl = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(jsonResponse({ ok: 1 }))
      .mockResolvedValueOnce(jsonResponse({}, 429))
      .mockResolvedValueOnce(jsonResponse({ ok: 2 }))
    const { fetchJson } = createFetcher({ fetchImpl, cache: null, retryDelayMs: 0 })
    expect(await fetchJson('https://example.com/a')).toEqual({ ok: 1 })
    expect(await fetchJson('https://example.com/b')).toEqual({ ok: 2 })
    expect(fetchImpl).toHaveBeenCalledTimes(4)
  })

  it('neither caches nor returns a response its check rejects, asking again if the service says so', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ error: 'busy' }))
      .mockResolvedValueOnce(jsonResponse({ ok: 1 }))
      .mockResolvedValueOnce(jsonResponse({ error: 'bad' }))
      .mockResolvedValueOnce(jsonResponse({ ok: 2 }))
    const { fetchJson } = createFetcher({ fetchImpl, cache: null, retryDelayMs: 0 })
    const check = (d: unknown) => {
      const error = (d as { error?: string }).error
      if (error) throw new ServiceError(error, error === 'busy')
    }
    expect(await fetchJson('https://example.com/a', { check })).toEqual({ ok: 1 })
    await expect(fetchJson('https://example.com/b', { check })).rejects.toThrow('bad')
    expect(await fetchJson('https://example.com/b', { check })).toEqual({ ok: 2 })
    expect(fetchImpl).toHaveBeenCalledTimes(4)
  })

  it('gives up after one retry while a service stays busy, and asks afresh next time', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ error: 'busy' }))
    const cache = memoryCache()
    const { fetchJson } = createFetcher({ fetchImpl, cache, retryDelayMs: 0 })
    const check = () => {
      throw new ServiceError('busy', true)
    }
    await expect(fetchJson('https://example.com/a', { check })).rejects.toThrow(ServiceError)
    expect(fetchImpl).toHaveBeenCalledTimes(2)
    await expect(fetchJson('https://example.com/a', { check })).rejects.toThrow(ServiceError)
    expect(fetchImpl).toHaveBeenCalledTimes(4)
    expect(cache.entries.size).toBe(0)
  })

  it('shares one checked request between callers asking at once', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ error: 'bad' }))
      .mockResolvedValueOnce(jsonResponse({ ok: 1 }))
    const { fetchJson } = createFetcher({ fetchImpl, cache: null })
    const check = (d: unknown) => {
      if ((d as { error?: string }).error) throw new ServiceError('bad')
    }
    const both = await Promise.allSettled([
      fetchJson('https://example.com/a', { check }),
      fetchJson('https://example.com/a', { check }),
    ])
    expect(both.map((r) => r.status)).toEqual(['rejected', 'rejected'])
    expect(await fetchJson('https://example.com/a', { check })).toEqual({ ok: 1 })
  })

  it('does not retry a request the server refused (4xx)', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({}, 404))
    const { fetchJson } = createFetcher({ fetchImpl, cache: null, retryDelayMs: 0 })
    await expect(fetchJson('https://example.com/missing')).rejects.toBeInstanceOf(FetchError)
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })

  it('gives up on a stalled request, so "Try again" really asks again', async () => {
    vi.useFakeTimers()
    const stalled = () => new Promise<Response>(() => {})
    const fetchImpl = vi
      .fn()
      .mockImplementationOnce(stalled)
      .mockImplementationOnce(stalled)
      .mockResolvedValueOnce(jsonResponse({ ok: true }))
    const { fetchJson } = createFetcher({
      fetchImpl,
      cache: null,
      retryDelayMs: 10,
      timeoutMs: 1000,
    })
    const first = fetchJson('https://example.com/x').catch((e: unknown) => e)
    await vi.advanceTimersByTimeAsync(1000 + 10 + 1000)
    const error = await first
    expect(error).toBeInstanceOf(FetchTimeout)
    // The stalled request was aborted, not left running.
    expect((fetchImpl.mock.calls[0][1] as RequestInit).signal?.aborted).toBe(true)
    expect(await fetchJson('https://example.com/x')).toEqual({ ok: true })
    expect(fetchImpl).toHaveBeenCalledTimes(3)
  })

  it('reads a JSON response however long it takes, as long as it keeps arriving', async () => {
    vi.useFakeTimers()
    let feed!: ReadableStreamDefaultController<Uint8Array>
    const body = new ReadableStream<Uint8Array>({ start: (c) => void (feed = c) })
    const fetchImpl = vi.fn(async () => new Response(body))
    const { fetchJson } = createFetcher({ fetchImpl, cache: null, timeoutMs: 1000 })
    const data = fetchJson('https://example.com/big.json')
    // A big file on a slow or busy connection: well past the limit in all, never stalled.
    for (const part of ['{"ok"', ':', 'true}']) {
      await vi.advanceTimersByTimeAsync(900)
      feed.enqueue(new TextEncoder().encode(part))
    }
    feed.close()
    expect(await data).toEqual({ ok: true })
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })

  it('downloads a file however long it takes, as long as it keeps arriving', async () => {
    vi.useFakeTimers()
    let feed!: ReadableStreamDefaultController<Uint8Array>
    const body = new ReadableStream<Uint8Array>({ start: (c) => void (feed = c) })
    const fetchImpl = vi.fn(async () => new Response(body))
    const { fetchFile } = createFetcher({ fetchImpl, cache: null, timeoutMs: 1000 })
    const file = fetchFile('https://example.com/grid.bin')
    for (const byte of [1, 2, 3]) {
      await vi.advanceTimersByTimeAsync(900)
      feed.enqueue(new Uint8Array([byte]))
    }
    feed.close()
    expect([...new Uint8Array(await file)]).toEqual([1, 2, 3])
  })

  it('gives up on a file download that stalls, and asks once more', async () => {
    vi.useFakeTimers()
    const stalling = () => {
      const body = new ReadableStream<Uint8Array>({
        start: (c) => c.enqueue(new Uint8Array([1])), // then nothing more
      })
      return Promise.resolve(new Response(body))
    }
    const fetchImpl = vi
      .fn()
      .mockImplementationOnce(stalling)
      .mockImplementationOnce(stalling)
      .mockResolvedValueOnce(new Response(new Uint8Array([7, 8])))
    const { fetchFile } = createFetcher({
      fetchImpl,
      cache: null,
      retryDelayMs: 10,
      timeoutMs: 1000,
    })
    const first = fetchFile('https://example.com/grid.bin').catch((e: unknown) => e)
    await vi.advanceTimersByTimeAsync(1000 + 10 + 1000)
    expect(await first).toBeInstanceOf(FetchTimeout)
    // The stalled download was stopped, not left running.
    expect((fetchImpl.mock.calls[0][1] as RequestInit).signal?.aborted).toBe(true)
    expect([...new Uint8Array(await fetchFile('https://example.com/grid.bin'))]).toEqual([7, 8])
  })

  it('throws FetchError for a file the server refuses, without retrying', async () => {
    const fetchImpl = vi.fn(async () => new Response('gone', { status: 404 }))
    const { fetchFile } = createFetcher({ fetchImpl, cache: null, retryDelayMs: 0 })
    await expect(fetchFile('https://example.com/grid.bin')).rejects.toBeInstanceOf(FetchError)
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })

  it('asks the network when the on-device cache is too slow to answer', async () => {
    vi.useFakeTimers()
    const stuck: PersistentCache = { get: () => new Promise(() => {}), set: async () => {} }
    const fetchImpl = vi.fn(async () => jsonResponse({ a: 1 }))
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { fetchJson } = createFetcher({ fetchImpl, cache: stuck, cacheReadTimeoutMs: 500 })
    const result = fetchJson('https://example.com/x')
    await vi.advanceTimersByTimeAsync(500)
    expect(await result).toEqual({ a: 1 })
    warn.mockRestore()
  })
})

describe('fetcher memory limits', () => {
  it('evicts the least recently used entries beyond the cap', async () => {
    const { MEMORY_ENTRIES } = await import('./fetcher')
    const fetchImpl = vi.fn(async () => jsonResponse({}))
    const { fetchJson } = createFetcher({ fetchImpl, cache: null })
    for (let i = 0; i <= MEMORY_ENTRIES; i++) await fetchJson(`https://example.com/${i}`)
    expect(fetchImpl).toHaveBeenCalledTimes(MEMORY_ENTRIES + 1)
    await fetchJson('https://example.com/0') // evicted already (cap exceeded) → refetch
    expect(fetchImpl).toHaveBeenCalledTimes(MEMORY_ENTRIES + 2)
    await fetchJson(`https://example.com/${MEMORY_ENTRIES}`) // recent → still cached
    expect(fetchImpl).toHaveBeenCalledTimes(MEMORY_ENTRIES + 2)
  })

  it('prunes expired, undated and app-file entries by their dates alone', async () => {
    const store = new Map<string, unknown>([
      ['https://example.com/old', 1],
      ['https://example.com/fresh', 2],
      ['https://example.com/undated', 3],
      ['https://app.example/data/sky/stars.json', 4],
    ])
    // Expiry dates are kept apart from the responses, as on the device.
    const dates = new Map([
      ['https://example.com/old', 5],
      ['https://example.com/fresh', 50],
      ['https://app.example/data/sky/stars.json', 50],
    ])
    const cache: PersistentCache = {
      get: async () => undefined,
      set: async () => {},
      prune: async (isStale) => {
        for (const k of store.keys()) if (isStale(k, dates.get(k))) store.delete(k)
      },
    }
    await createFetcher({ cache, now: () => 10, appOrigin: 'https://app.example' }).prune()
    expect([...store.keys()]).toEqual(['https://example.com/fresh'])
  })

  it('clears memory and on-device copies, so the next request goes to the network', async () => {
    const cache = { ...memoryCache(), clear: async () => cache.entries.clear() }
    const fetchImpl = vi.fn(async () => jsonResponse({ a: 1 }))
    const fetcher = createFetcher({ fetchImpl, cache })
    await fetcher.fetchJson('https://example.com/x')
    await new Promise((r) => setTimeout(r, 0))
    expect(cache.entries.size).toBe(1)
    await fetcher.clear()
    expect(cache.entries.size).toBe(0)
    await fetcher.fetchJson('https://example.com/x')
    expect(fetchImpl).toHaveBeenCalledTimes(2)
  })
})
