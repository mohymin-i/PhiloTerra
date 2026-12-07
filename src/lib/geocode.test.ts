import { beforeEach, describe, expect, it, vi } from 'vitest'
import { labelFor, reverseGeocodeDetails, reverseLabel, searchPlaces } from './geocode'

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

describe('reverse geocoding a point', () => {
  const at = (properties: object) => ({ geometry: { coordinates: [0, 0] }, properties })
  const kansas = (county: string) => ({ countrycode: 'US', country: 'United States', state: 'Kansas', county, type: 'street', osm_key: 'highway' }) // prettier-ignore
  const found = (...places: object[]) => ({ features: places.map(at) })

  it('names a point from the nearest mapped place within 1 km', async () => {
    fetchJson.mockResolvedValueOnce(found({ ...shop, countrycode: 'it' }))
    const details = await reverseGeocodeDetails(41.9, 12.5)
    expect(details).toMatchObject({
      name: 'Castro Pretorio, Rome, Lazio, Italy',
      countryCode: 'IT',
    })
    expect(fetchJson).toHaveBeenCalledTimes(1)
  })

  it('looks 10 km around a point far from anything mapped, keeping the areas the places share', async () => {
    fetchJson
      .mockResolvedValueOnce(found())
      .mockResolvedValueOnce(found(kansas('Barton'), kansas('Barton'), kansas('Rice')))
    const details = await reverseGeocodeDetails(38.5, -98.5)
    expect(fetchJson.mock.calls[1][0]).toMatch(/&radius=10&limit=5$/)
    expect(details).toEqual({
      name: 'Kansas, United States',
      countryCode: 'US',
      state: 'Kansas',
      country: 'United States',
    })
  })

  it('names only the country when the places around lie in different states', async () => {
    const nebraska = { ...kansas('Webster'), state: 'Nebraska' }
    fetchJson
      .mockResolvedValueOnce(found())
      .mockResolvedValueOnce(found(kansas('Jewell'), nebraska))
    const details = await reverseGeocodeDetails(40.0, -98.5)
    expect(details).toMatchObject({ name: 'United States', countryCode: 'US', state: undefined })
  })

  it('names no country when the places around lie on both sides of a border', async () => {
    const canada = { countrycode: 'CA', country: 'Canada', state: 'Saskatchewan' }
    fetchJson.mockResolvedValueOnce(found()).mockResolvedValueOnce(found(kansas('Divide'), canada))
    const details = await reverseGeocodeDetails(49.0, -103.5)
    expect(details).toEqual({
      name: null,
      countryCode: null,
      borderOf: ['United States', 'Canada'],
    })
  })

  it('names nothing with nothing mapped within 10 km (open sea, empty desert)', async () => {
    fetchJson.mockResolvedValueOnce(found()).mockResolvedValueOnce(found())
    expect(await reverseGeocodeDetails(30, -40)).toEqual({ name: null, countryCode: null })
  })
})
