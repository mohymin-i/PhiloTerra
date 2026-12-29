import { beforeEach, describe, expect, it, vi } from 'vitest'
import { cellFor, cellsAround, climateNormals } from './climate'

const { cells } = vi.hoisted(() => ({ cells: new Map<string, number>() }))

/** One tile holds the test's cells, each with its number as its rain in every month. */
vi.mock('../lib/fetcher', () => ({
  DAY: 0,
  fetchJson: async (url: string) => {
    const tileOf = (key: string) => {
      const [r, c] = key.split('_').map(Number)
      return `${Math.floor(r / 20)}_${Math.floor(c / 20)}`
    }
    if (url.endsWith('index.json')) return [...new Set([...cells.keys()].map(tileOf))]
    const tile = /(\d+_\d+)\.json$/.exec(url)![1]
    return Object.fromEntries(
      [...cells]
        .filter(([key]) => tileOf(key) === tile)
        .map(([key, rain]) => [key, [...Array(24).fill(100), ...Array(12).fill(rain)]]),
    )
  },
}))
vi.mock('../lib/selfHosted', () => ({
  dataUrl: (path: string) => path,
  loadOnce: <T>(load: () => T) => load,
}))

beforeEach(() => {
  cells.clear()
})

/** Grid points are at 89.979° N, 179.979° W and every half degree from there. */
const LAT = 89.97916666666667 - 0.5 * 100 // row 100
const LON = -179.97916666666666 + 0.5 * 300 // column 300

describe('climate normals', () => {
  it('come from the point of the grid nearest the place', async () => {
    cells.set('100_300', 1).set('100_301', 2)
    expect((await climateNormals(LAT, LON))![0].precip).toBe(1)
    expect((await climateNormals(LAT, LON + 0.3))![0].precip).toBe(2)
  })

  it('come from the nearest point on land for a place on the coast', async () => {
    // The place's own point is at sea; the land north of it is nearer than the land east of it.
    cells.set('100_301', 2).set('99_300', 3)
    expect((await climateNormals(LAT + 0.2, LON - 0.1))![0].precip).toBe(3)
    expect((await climateNormals(LAT, LON + 0.2))![0].precip).toBe(2)
    cells.clear()
    expect(await climateNormals(LAT, LON)).toBeNull()
  })

  it('count a degree of longitude shorter near the poles', () => {
    // At 70° N half a degree east is 19 km and half a degree north 56 km.
    const [r, c] = cellFor(70, 25)
    const [own, second, third] = cellsAround(70, 25)
    expect(own).toEqual([r, c])
    expect([second[0], third[0]]).toEqual([r, r])
  })

  it('stay on the grid at its edges', () => {
    expect(cellsAround(-90, 180).every(([r, c]) => r < 360 && c >= 0 && c < 720)).toBe(true)
    expect(cellsAround(90, -180)).toHaveLength(6)
  })
})
