import { describe, expect, it } from 'vitest'
import { LAYERS } from '../layers/registry'
import { layerSupports } from '../layers/types'
import { formatYear, yearToDate } from '../time/time'
import { DESTINATIONS } from './destinations'
import { MOMENTS, type Moment } from './moments'

const count = <K>(keys: K[]) => {
  const n = new Map<K, number>()
  for (const k of keys) n.set(k, (n.get(k) ?? 0) + 1)
  return n
}

describe('the hundred moments', () => {
  it('are a hundred, each its own', () => {
    expect(MOMENTS).toHaveLength(100)
    expect(new Set([...MOMENTS, ...DESTINATIONS].map((m) => m.id)).size).toBe(
      100 + DESTINATIONS.length,
    )
  })

  it('spread evenly over the world, with Europe no more than any other region', () => {
    const regions = count(MOMENTS.map((m) => m.region))
    expect(regions.size).toBe(9)
    for (const [region, n] of regions) {
      expect(n, region).toBeGreaterThanOrEqual(10)
      expect(n, region).toBeLessThanOrEqual(12)
    }
    expect(regions.get('Europe')).toBe(10)
  })

  it('spread evenly over time', () => {
    const era = (y: number) =>
      y < 1 ? 'BCE' : y < 1000 ? 'to 1000' : y < 1500 ? 'to 1500' : 'since'
    for (const [name, n] of count(MOMENTS.map((m) => era(m.when)))) {
      expect(n, name).toBeGreaterThanOrEqual(18)
      expect(n, name).toBeLessThanOrEqual(34)
    }
  })

  it('open at the year their blurbs give', () => {
    const missing = (m: Moment) => {
      const year = formatYear(m.when)
        .match(/\d[\d,]*/)![0]
        .replaceAll(',', '')
      return !m.blurb.replaceAll(',', '').includes(year)
    }
    expect(MOMENTS.filter(missing).map((m) => m.id)).toEqual([])
    const day = (id: string) =>
      yearToDate(MOMENTS.find((m) => m.id === id)!.when)!
        .toISOString()
        .slice(0, 16)
    expect(day('mactan')).toBe('1521-05-07T00:00')
    expect(day('india-1947')).toBe('1947-08-14T18:30')
  })

  it('use real layers, available at their moment', () => {
    for (const m of MOMENTS) {
      for (const id of m.layers) {
        const layer = LAYERS.find((l) => l.id === id)
        expect(layer, `${m.id}: ${id}`).toBeDefined()
        expect(layerSupports(layer!, m.when), `${m.id}: ${id}`).toBe(true)
      }
    }
  })
})
