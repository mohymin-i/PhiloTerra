import { describe, expect, it, vi } from 'vitest'
import type { HistoryEvent } from '../data/history'
import { randomEvent } from './random'

const event = (name: string, year = 1920): HistoryEvent =>
  ({
    id: 1,
    name,
    date: { from: year, to: year, circa: false },
    kind: 'event',
    lat: 0,
    lon: 0,
    sitelinks: 10,
  }) as HistoryEvent

vi.mock('../data/history', () => ({
  eventTileKeys: async () => ['0_0'],
  eventTile: async () => [
    event('solar eclipse of May 18, 1920'),
    event('lunar eclipse of June 4, 1993', 1993),
    event('Too early by a year', -3000), // 3001 BCE
    event('Founding of Rome', -752),
  ],
}))

describe('Surprise me', () => {
  it('never picks an eclipse (placed at sea), or anything from before 3000 BCE', async () => {
    for (const r of [0, 0.3, 0.6, 0.99]) {
      expect((await randomEvent(() => r))?.name).toBe('Founding of Rome')
    }
  })
})
