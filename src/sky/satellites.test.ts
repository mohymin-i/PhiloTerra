import { describe, expect, it } from 'vitest'
import { json2satrec } from 'satellite.js'
import { MAX_PASS_LATITUDE, findPasses, isSunlit } from './satellites'
import { auroraOutlook, type AuroraGrid } from './aurora'
import iss from './iss.fixture.json'

describe('space station passes', () => {
  // Real ISS elements (CelesTrak, epoch 21 Nov 2026).
  const satrec = json2satrec(iss as Parameters<typeof json2satrec>[0])
  const epoch = new Date(`${iss.EPOCH}Z`)

  it('finds plausible ISS passes over Rome', () => {
    const passes = findPasses('ISS', satrec, { lat: 41.9, lon: 12.5 }, epoch, 3)
    // The ISS passes over mid-latitudes several times a day.
    expect(passes.length).toBeGreaterThan(5)
    for (const p of passes) {
      const minutes = (p.end.getTime() - p.start.getTime()) / 60_000
      expect(minutes).toBeGreaterThan(0)
      expect(minutes).toBeLessThan(12)
      expect(p.maxElevation).toBeGreaterThanOrEqual(10)
      expect(p.maxElevation).toBeLessThanOrEqual(90)
    }
  })

  it('never passes above 10° far outside its 51.6° inclination', () => {
    expect(findPasses('ISS', satrec, { lat: -85, lon: 0 }, epoch, 2)).toHaveLength(0)
  })

  it('rises 10° up as far from the equator as MAX_PASS_LATITUDE, and no farther', () => {
    const near = { lat: MAX_PASS_LATITUDE - 1, lon: 10 }
    const beyond = { lat: MAX_PASS_LATITUDE + 1, lon: 10 }
    expect(findPasses('ISS', satrec, near, epoch, 3).length).toBeGreaterThan(0)
    expect(findPasses('ISS', satrec, beyond, epoch, 3)).toHaveLength(0)
  })

  it('detects Earth shadow', () => {
    const sun: [number, number, number] = [1, 0, 0]
    expect(isSunlit({ x: 7000, y: 0, z: 0 }, sun)).toBe(true)
    expect(isSunlit({ x: -7000, y: 0, z: 0 }, sun)).toBe(false)
    // Behind Earth but far enough off-axis to be lit.
    expect(isSunlit({ x: -3000, y: 6700, z: 0 }, sun)).toBe(true)
  })
})

describe('aurora outlook', () => {
  const grid: AuroraGrid = {
    forecastTime: new Date('2026-11-22T02:00:00Z'),
    points: [],
    at: (lat) => (lat >= 66 ? 40 : 0),
  }
  it('stops looking poleward at the pole', () => {
    const polar: AuroraGrid = {
      ...grid,
      at: (lat) => {
        if (Math.abs(lat) > 90) throw new Error(`no cell at ${lat}`)
        return lat >= 89 ? 30 : 0
      },
    }
    expect(auroraOutlook(polar, 86, 0)).toEqual({ overhead: 0, horizon: 30 })
    expect(auroraOutlook(polar, -86, 0)).toEqual({ overhead: 0, horizon: 0 })
  })

  it('looks poleward for aurora on the horizon', () => {
    expect(auroraOutlook(grid, 70, 20)).toEqual({ overhead: 40, horizon: 40 })
    expect(auroraOutlook(grid, 60, 20)).toEqual({ overhead: 0, horizon: 40 })
    expect(auroraOutlook(grid, 50, 20)).toEqual({ overhead: 0, horizon: 0 })
  })
})
