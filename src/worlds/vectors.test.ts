import { describe, expect, it } from 'vitest'
import { distanceKm } from '../lib/geo'
import { icosphere } from './grid'
import { history } from './history'
import { DEFAULT_PARAMS } from './params'
import { buildWorld } from './tectonics'
import { worldVectors } from './vectors'

const grid = icosphere(5)
const world = buildWorld({ seed: 'Veloria', ...DEFAULT_PARAMS }, grid)
const frames = [...history(world)]
const vectors = worldVectors(grid, frames[frames.length - 1], world.radiusKm)

describe('world overlays', () => {
  it('draw every kind of plate boundary', () => {
    const kinds = vectors.boundaries.features.map((f) => f.properties.kind)
    expect(kinds.sort()).toEqual(['convergent', 'divergent', 'transform'])
    for (const f of vectors.boundaries.features) {
      expect(f.geometry.coordinates.length).toBeGreaterThan(0)
    }
  })

  it('never draw a segment the long way round the globe', () => {
    // Each segment spans part of one grid triangle (cells ~2° apart here).
    for (const f of vectors.boundaries.features) {
      for (const [a, b] of f.geometry.coordinates) {
        expect(distanceKm(a[1], a[0], b[1], b[0])).toBeLessThan(400)
        expect(Math.abs(a[0] - b[0])).toBeLessThanOrEqual(180)
      }
    }
  })

  it('show where the plates are heading, and the hotspots', () => {
    expect(vectors.motion.features.length).toBeGreaterThan(50)
    expect(vectors.motion.features.length).toBeLessThanOrEqual(162)
    for (const f of vectors.motion.features) {
      // Speeds in cm a year, within Earth's range.
      expect(f.properties.speed).toBeLessThan(13)
      for (const [lon, lat] of f.geometry.coordinates) {
        expect(Number.isFinite(lon) && Number.isFinite(lat)).toBe(true)
      }
    }
    expect(vectors.hotspots.features).toHaveLength(8)
  })
})
