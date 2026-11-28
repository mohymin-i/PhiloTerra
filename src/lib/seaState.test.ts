import { beforeEach, describe, expect, it, vi } from 'vitest'
import { FetchError } from './fetcher'
import { seaState } from './openMeteo'

const { fetchJson } = vi.hoisted(() => ({ fetchJson: vi.fn() }))
vi.mock('./fetcher', async (actual) => ({ ...(await actual<object>()), fetchJson }))

// Braces: a function returned from beforeEach would run as cleanup, calling the mock.
beforeEach(() => {
  fetchJson.mockReset()
})

const MARINE = 'https://marine-api.open-meteo.com/v1/marine'
const refuse = (status: number, body?: string) =>
  fetchJson.mockImplementation(async () => {
    throw new FetchError(MARINE, status, body)
  })

describe('sea state', () => {
  it('reads the current waves', async () => {
    fetchJson.mockResolvedValue({ current: { wave_height: 1.2, wave_period: 7, wave_direction: 200, sea_surface_temperature: 14 } }) // prettier-ignore
    expect(await seaState(41.7, 12.25)).toMatchObject({ waveHeight: 1.2, seaTemperature: 14 })
  })

  it('is null on land, near the coast (nulls) or far from any sea (refused)', async () => {
    fetchJson.mockResolvedValue({ current: { wave_height: null } })
    expect(await seaState(41.9, 12.5)).toBeNull()
    const body = '{"error":true,"reason":"No data is available for this location"}'
    refuse(400, body)
    expect(await seaState(-85, 45)).toBeNull()
  })

  it('reports other failures', async () => {
    refuse(400, '{"reason":"Parameter wrong"}')
    await expect(seaState(0, 0)).rejects.toBeInstanceOf(FetchError)
    refuse(503)
    await expect(seaState(0, 0)).rejects.toBeInstanceOf(FetchError)
  })
})
