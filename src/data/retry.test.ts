import { beforeEach, describe, expect, it, vi } from 'vitest'
import { cellFor, climateNormals } from './climate'
import { peopleNear } from './history'

const { fetchJson } = vi.hoisted(() => ({ fetchJson: vi.fn() }))
vi.mock('../lib/fetcher', () => ({ DAY: 86_400_000, fetchJson }))

beforeEach(() => {
  fetchJson.mockReset()
  // The readers resolve data URLs against the page.
  vi.stubGlobal('window', { location: { href: 'http://localhost/' } })
})

describe('self-hosted readers after a failed load', () => {
  it('report the failure, then retry the history index', async () => {
    fetchJson.mockRejectedValueOnce(new Error('offline'))
    await expect(peopleNear(41.9, 12.5)).rejects.toThrow('offline')

    const caesar = [1, 'Caesar', -99, -43, 41.9, 12.5, 41.89, 12.48, 100]
    fetchJson.mockImplementation(async (url: string) =>
      url.endsWith('index.json') ? ['8_2'] : [caesar],
    )
    expect((await peopleNear(41.9, 12.5)).map((p) => p.name)).toEqual(['Caesar'])
  })

  it('retry the climate index', async () => {
    fetchJson.mockRejectedValueOnce(new Error('offline'))
    await expect(climateNormals(41.9, 12.5)).rejects.toThrow('offline')

    const [r, c] = cellFor(41.9, 12.5)
    const tile = `${Math.floor(r / 20)}_${Math.floor(c / 20)}`
    const values = Array.from({ length: 36 }, (_, i) => i)
    fetchJson.mockImplementation(async (url: string) =>
      url.endsWith('index.json') ? [tile] : { [`${r}_${c}`]: values },
    )
    expect((await climateNormals(41.9, 12.5))?.[0]).toEqual({
      month: 0,
      high: 0,
      low: 1.2,
      precip: 24,
    })
  })
})
