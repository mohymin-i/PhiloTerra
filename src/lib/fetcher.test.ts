import { afterEach, describe, expect, it, vi } from 'vitest'
import { createFetcher, FetchError, type CacheEntry, type PersistentCache } from './fetcher'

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
      .mockResolvedValueOnce(jsonResponse({}, 503))
      .mockResolvedValueOnce(jsonResponse({ ok: true }))
    const { fetchJson } = createFetcher({ fetchImpl, cache: null })
    await expect(fetchJson('https://example.com/x')).rejects.toBeInstanceOf(FetchError)
    expect(await fetchJson('https://example.com/x')).toEqual({ ok: true })
  })
})
