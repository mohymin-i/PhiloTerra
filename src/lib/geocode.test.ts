import { beforeEach, describe, expect, it, vi } from 'vitest'
import { labelFor, reverseLabel, searchPlaces } from './geocode'

const { fetchJson } = vi.hoisted(() => ({ fetchJson: vi.fn() }))
vi.mock('./fetcher', () => ({ DAY: 86_400_000, fetchJson }))

beforeEach(() => {
  fetchJson.mockReset()
})

/** Real Photon reverse results (trimmed). */
const shop = { name: 'Green Line Tours', type: 'house', osm_key: 'shop', osm_value: 'ticket', locality: 'Castro Pretorio', district: 'Municipio Roma I', city: 'Rome', state: 'Lazio', country: 'Italy' } // prettier-ignore
const mast = { name: 'WSKQ-FM (New York)', type: 'house', osm_key: 'man_made', osm_value: 'tower', locality: 'Koreatown', district: 'Manhattan', city: 'New York', state: 'New York', country: 'United States' } // prettier-ignore
const peak = { name: 'Mont Blanc / Monte Bianco', type: 'other', osm_key: 'natural', osm_value: 'peak', city: 'Saint-Gervais-les-Bains', state: 'Auvergne-Rhône-Alpes', country: 'France' } // prettier-ignore
const city = { name: 'Lyon', type: 'city', osm_key: 'place', osm_value: 'city', state: 'Auvergne-Rhône-Alpes', country: 'France' } // prettier-ignore

describe('place names', () => {
  it('name a clicked point after its area, not the nearest shop or mast', () => {
    expect(reverseLabel(shop)).toBe('Castro Pretorio, Rome, Lazio, Italy')
    expect(reverseLabel(mast)).toBe('Koreatown, New York, United States')
  })

  it('keep the names of landmarks and areas', () => {
    expect(reverseLabel(peak)).toBe(
      'Mont Blanc / Monte Bianco, Saint-Gervais-les-Bains, Auvergne-Rhône-Alpes, France',
    )
    expect(reverseLabel(city)).toBe('Lyon, Auvergne-Rhône-Alpes, France')
  })

  it('are empty with no address at all (open sea), so the panel shows none', () => {
    expect(reverseLabel({ type: 'house', osm_key: 'shop' })).toBe('')
  })

  it('still show search results under their own name', () => {
    expect(labelFor(shop)).toBe('Green Line Tours, Rome, Lazio, Italy')
  })

  it('drop search results that repeat a label', async () => {
    const kyoto = (lon: number, type: string) => ({
      geometry: { coordinates: [lon, 35] },
      properties: { name: 'Kyoto', type, state: 'Kyoto Prefecture', country: 'Japan' },
    })
    fetchJson.mockResolvedValue({ features: [kyoto(135.76, 'city'), kyoto(135.77, 'county')] })
    const results = await searchPlaces('Kyoto')
    expect(results.map((r) => r.label)).toEqual(['Kyoto, Kyoto Prefecture, Japan'])
    expect(results[0].zoom).toBe(10)
  })
})
