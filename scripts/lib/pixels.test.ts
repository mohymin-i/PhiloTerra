import { describe, expect, it } from 'vitest'
import { components, nearest, opened } from './pixels.ts'

const grid = (...rows: string[]) => Int8Array.from(rows.join(''), (c) => (c === '#' ? 1 : 0))

describe('pixels', () => {
  it('finds each pixel’s nearest set one', () => {
    const width = 40
    const mask = new Uint8Array(width * 30)
    const set = [45, 333, 700, 1111]
    for (const i of set) mask[i] = 1
    const found = nearest(mask, width)
    for (let i = 0; i < mask.length; i++) {
      const away = set.map((j) =>
        Math.hypot((i % width) - (j % width), Math.floor(i / width) - Math.floor(j / width)),
      )
      expect(found.distance(i)).toBeCloseTo(Math.min(...away), 0)
    }
  })

  it('opening drops thin lines and keeps blocks', () => {
    const values = grid('#######..', '#####....', '#####....', '#####....', '#####....')
    const kept = opened(values, 1, 1, 9)
    expect(kept[2 * 9 + 2]).toBe(1)
    expect(kept[6]).toBe(0)
  })

  it('groups pixels touching at an edge, not across rows’ ends', () => {
    const mask = Uint8Array.from(grid('##..#', '#...#', '..#..'))
    expect(components(mask, 5).map((g) => g.length)).toEqual([3, 2, 1])
  })
})
