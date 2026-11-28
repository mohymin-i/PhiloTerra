import { beforeEach, describe, expect, it, vi } from 'vitest'
import { accuracyWarning, paleoPosition, periodAt, snapMa } from './deepTime'

const { fetchJson } = vi.hoisted(() => ({ fetchJson: vi.fn() }))
vi.mock('../lib/fetcher', () => ({ DAY: 86_400_000, fetchJson }))

// Braces: a function returned from beforeEach would run as cleanup, calling the mock.
beforeEach(() => {
  fetchJson.mockReset()
})

describe('deep time', () => {
  it('snaps times to shared steps', () => {
    expect(snapMa(0.2)).toBe(1)
    expect(snapMa(6.4)).toBe(6)
    expect(snapMa(66)).toBe(65)
    expect(snapMa(68)).toBe(70)
    expect(snapMa(252)).toBe(250)
    expect(snapMa(4000)).toBe(1000)
  })

  it('names the geologic period', () => {
    expect(periodAt(66.5)?.name).toBe('Cretaceous')
    expect(periodAt(65.9)?.name).toBe('Paleogene')
    expect(periodAt(150)?.name).toBe('Jurassic')
    expect(periodAt(1)?.name).toBe('Quaternary')
    expect(periodAt(1200)).toBeNull()
  })

  it('warns about accuracy only past the slider, and says when nothing can be shown', () => {
    expect(accuracyWarning(66)).toBeNull()
    expect(accuracyWarning(500)).toBeNull()
    expect(accuracyWarning(600)).toMatch(/^Accuracy warning/)
    expect(accuracyWarning(1500)).toMatch(/today's continents/)
  })
})

describe('paleo position', () => {
  const answer = (coordinates: [number, number][]) =>
    fetchJson.mockResolvedValue({ type: 'MultiPoint', coordinates })

  it('reads the reconstructed point as lat/lon', async () => {
    answer([[30.0052, 23.4664]])
    expect(await paleoPosition(48.86, 2.35, 500)).toEqual({ lat: 23.4664, lon: 30.0052 })
  })

  it("is null where GPlates says no plate carried the point (Iceland's young crust)", async () => {
    answer([[999.99, 999.99]])
    expect(await paleoPosition(64.96, -19.02, 66)).toBeNull()
  })

  it('rejects other positions off the globe instead of passing them to the map', async () => {
    answer([[10, 120]])
    await expect(paleoPosition(0, 0, 100)).rejects.toThrow('invalid position')
  })
})
