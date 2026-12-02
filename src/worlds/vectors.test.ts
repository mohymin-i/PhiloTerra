import { describe, expect, it } from 'vitest'
import { distanceKm } from '../lib/geo'
import { icosphere } from './grid'
import { history, MAX_PLATES } from './history'
import { DEFAULT_PARAMS } from './params'
import { Gazetteer, plateRegions } from './regions'
import { BOUNDARY, buildWorld } from './tectonics'
import { computeClimate } from './climate'
import { hydrology } from './hydrology'
import { boundaryLengths, RIVER_MIN, riverLines, worldVectors } from './vectors'

const grid = icosphere(5)
const world = buildWorld({ seed: 'Cthonia', ...DEFAULT_PARAMS }, grid)
const frames = [...history(world)]
const last = frames[frames.length - 1]
const vectors = worldVectors(grid, last, world.radiusKm)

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

  it('label each named place and plate where its middle is', () => {
    const gazetteer = new Gazetteer('Cthonia', grid, 10, MAX_PLATES)
    for (const f of frames) gazetteer.add(f)
    const { land, water, range } = gazetteer.frames.at(-1)!
    const regions = [...land, ...water, ...range, ...plateRegions(grid, last, 'Cthonia')]
    const { labels } = worldVectors(grid, last, world.radiusKm, regions)
    expect(labels.features.map((f) => f.properties.name)).toEqual(regions.map((r) => r.name))
    const kinds = new Set(labels.features.map((f) => f.properties.kind))
    for (const kind of ['continent', 'island', 'ocean', 'sea', 'range', 'plate'] as const) {
      expect(kinds).toContain(kind)
    }
    for (const f of labels.features) {
      const [lon, lat] = f.geometry.coordinates
      expect(Math.abs(lon)).toBeLessThanOrEqual(180)
      expect(Math.abs(lat)).toBeLessThanOrEqual(90)
    }
  })
})

describe('rivers', () => {
  const climate = computeClimate(last, grid, { seed: 'Cthonia', ...DEFAULT_PARAMS })
  const water = hydrology(grid, last.elevation, climate.rain, climate.evaporation, world.radiusKm)
  const rivers = riverLines(grid, last.elevation, water)

  it('draw the big rivers as unbroken curves over land', () => {
    expect(rivers.features.length).toBeGreaterThan(20)
    for (const f of rivers.features) {
      expect(f.properties.flow).toBeGreaterThanOrEqual(RIVER_MIN)
      const points = f.geometry.coordinates
      for (let i = 1; i < points.length; i++) {
        const [a, b] = [points[i - 1], points[i]]
        expect(Number.isFinite(b[0]) && Number.isFinite(b[1])).toBe(true)
        // Steps of under a cell (~220 km here), never the long way round.
        expect(distanceKm(a[1], a[0], b[1], b[0])).toBeLessThan(250)
        expect(Math.abs(a[0] - b[0])).toBeLessThanOrEqual(180)
      }
    }
  })
})

describe('boundary lengths', () => {
  it('measure a great circle’s true length, whichever way it runs', () => {
    // Two plates split by a plane, their boundary all of one kind.
    const g = icosphere(6)
    for (const n of [
      [0, 0, 1],
      [1, 0, 0],
      [0.6, 0.64, 0.48],
      [0.3, -0.5, 0.812],
    ]) {
      const plate = new Uint8Array(g.count)
      for (let c = 0; c < g.count; c++) {
        const d = n[0] * g.xyz[3 * c] + n[1] * g.xyz[3 * c + 1] + n[2] * g.xyz[3 * c + 2]
        plate[c] = d > 0 ? 1 : 0
      }
      const boundary = new Uint8Array(g.count).fill(BOUNDARY.transform)
      const km = boundaryLengths(g, { ...last, plate, boundary }, 6371)
      expect(km.transforms / (2 * Math.PI * 6371)).toBeGreaterThan(0.95)
      expect(km.transforms / (2 * Math.PI * 6371)).toBeLessThan(1.05)
      expect(km.trenches + km.collisions + km.ridges).toBe(0)
    }
  })
})
