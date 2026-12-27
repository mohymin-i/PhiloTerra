import { beforeAll, describe, expect, it, vi } from 'vitest'
import { data, fs } from '../worlds/testData'
import { farmingAt, FARMING_FROM, type FarmingMap, farmingText, loadFarming } from './farming'

vi.mock('../lib/fetcher', () => ({
  DAY: 0,
  fetchJson: async (url: string) =>
    JSON.parse(new TextDecoder().decode(fs.readFileSync(data(url)))),
}))
vi.mock('../lib/selfHosted', () => ({
  dataUrl: (path: string) => path,
  loadOnce: <T>(load: () => T) => load,
}))

/** The traced areas against early farming sites, placed independently of the map. */
describe('the shipped map of farming', () => {
  let map: FarmingMap
  beforeAll(async () => {
    map = await loadFarming()
  })

  it.each([
    ['Jericho', 31.87, 35.44, 9600, 8300],
    ['Göbekli Tepe', 37.22, 38.92, 9600, 8300],
    ['Çatalhöyük', 37.67, 32.83, 8300, 7100],
    ['Knossos', 35.3, 25.16, 6700, 6700],
    ['Sesklo', 39.36, 22.84, 6600, 5700],
    ['Lepenski Vir', 44.56, 22.02, 6000, 5700],
    ['Cyprus (Khirokitia)', 34.8, 33.34, 8300, 8300],
    ['Prague', 50.08, 14.43, 5400, 5300],
    ['Cologne', 50.94, 6.9, 5200, 5100],
    ['Valencia', 39.3, -0.6, 5600, 5400],
    ['Lisbon', 38.8, -9.1, 5500, 5100],
    ['Stonehenge', 51.18, -1.83, 4100, 3900],
    ['Roskilde', 55.64, 12.08, 4100, 4000],
  ])('has %s farmed by its date', (_, lat, lon, first, last) => {
    const area = farmingAt(map, lat, lon)
    expect(area).not.toBeNull()
    expect(1 - area!.from).toBeLessThanOrEqual(first)
    expect(1 - area!.to).toBeGreaterThanOrEqual(last)
  })

  it.each([
    ['Moscow', 55.75, 37.6],
    ['Stockholm', 59.3, 18],
    ['Cairo', 30.04, 31.2],
    ['Galicia', 42.9, -8],
    ['the Alps at Davos', 46.8, 9.8],
    ['Beijing', 39.9, 116.4],
  ])('claims nothing for %s', (_, lat, lon) => {
    expect(farmingAt(map, lat, lon)).toBeNull()
  })

  it('starts in the Fertile Crescent and has every area’s years in order', () => {
    for (const { properties: p } of map.features) {
      expect(p.from).toBeGreaterThanOrEqual(FARMING_FROM)
      expect(p.to).toBeGreaterThanOrEqual(p.from)
    }
    const first = map.features.filter((f) => f.properties.from === FARMING_FROM)
    expect(first.map((f) => f.properties.culture)).toEqual(['Pre-Pottery Neolithic A'])
  })
})

it('says where farming stood in a year', () => {
  const area = { culture: 'Early Linear Pottery', from: -5399, to: -5299 }
  expect(farmingText(area, -6000)).toMatch(/not reached here yet.*5400 and 5300 BCE/)
  expect(farmingText(area, -5350)).toMatch(/was spreading/)
  expect(farmingText({ ...area, to: area.from }, -5000)).toBe(
    'Farming had reached here by about 5400 BCE (Early Linear Pottery).',
  )
})
