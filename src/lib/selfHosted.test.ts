import { describe, expect, it, vi } from 'vitest'
import { loadOnce } from './selfHosted'

describe('loadOnce', () => {
  it('shares one load between callers', async () => {
    const load = vi.fn(async () => 42)
    const get = loadOnce(load)
    expect(await Promise.all([get(), get()])).toEqual([42, 42])
    expect(load).toHaveBeenCalledTimes(1)
  })

  it('forgets a failure, so the next call loads again', async () => {
    const load = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce('ok')
    const get = loadOnce(load)
    await expect(get()).rejects.toThrow('offline')
    expect(await get()).toBe('ok')
    expect(load).toHaveBeenCalledTimes(2)
  })
})
