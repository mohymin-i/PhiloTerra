import { beforeAll, describe, expect, it, vi } from 'vitest'
import { data, fs } from '../worlds/testData'
import {
  type DatedSite,
  type EarlySite,
  formatSpan,
  loadDatedSites,
  loadEarlySites,
  sitesNear,
  spansMoment,
  speciesAt,
} from './prehistory'

vi.mock('../lib/fetcher', () => ({
  DAY: 0,
  fetchJson: async (url: string) =>
    JSON.parse(new TextDecoder().decode(fs.readFileSync(data(url)))),
}))
vi.mock('../lib/selfHosted', () => ({
  dataUrl: (path: string) => path,
  loadOnce: <T>(load: () => T) => load,
}))

/** The shipped files against what is well established, whoever's database it comes from. */
describe('the shipped early sites', () => {
  let sites: EarlySite[]
  let dated: DatedSite[]
  beforeAll(async () => {
    ;[sites, dated] = await Promise.all([loadEarlySites(), loadDatedSites()])
  })
  const inBox = (s: { lat: number; lon: number }, w: number, e: number, lo: number, hi: number) =>
    s.lon >= w && s.lon <= e && s.lat >= lo && s.lat <= hi

  it('have each species in its time', () => {
    expect(speciesAt(sites, 3_200_000)).toEqual(['australopithecus'])
    const among = speciesAt(sites, 55_000)
    expect(among).toEqual(expect.arrayContaining(['sapiens', 'neanderthal', 'luzonensis']))
    expect(among).not.toContain('australopithecus')
    expect(speciesAt(sites, 80_000)).toContain('floresiensis')
    expect(speciesAt(sites, 20_000)).toEqual(['sapiens'])
    expect(speciesAt(sites, 300_000)).toContain('naledi')
  })

  it('have earlier humans in Africa and Eurasia only, Neanderthals outside Africa', () => {
    for (const s of sites) {
      const old = s.finds.filter((f) => f.to > 70_000)
      if (old.length) expect(inBox(s, -20, 150, -36, 60), s.name).toBe(true)
      if (s.finds.some((f) => f.species === 'neanderthal')) {
        expect(s.lat, s.name).toBeGreaterThan(29)
      }
    }
  })

  it('mark the sites whose age is disputed', () => {
    const debated = sites.filter((s) => s.debated).map((s) => s.name)
    expect(debated.sort()).toEqual(['Cooper’s Ferry', 'Madjedbebe', 'Monte Verde', 'White Sands'])
  })

  it('have nobody in the Americas before White Sands', () => {
    const americas = <T extends { lat: number; lon: number }>(list: T[]) =>
      list.filter((s) => inBox(s, -170, -34, -60, 75))
    const first = Math.max(...americas(sites).flatMap((s) => s.finds.map((f) => f.from)))
    expect(first).toBe(23_000)
    expect(Math.max(...americas(dated).flatMap((s) => s.spans.map(([from]) => from)))).toBeLessThan(
      13_501,
    )
  })

  it('have the Upper Paleolithic at its best-known places', () => {
    const cromagnon = sitesNear(sites, 44.94, 1.01, 30)
    expect(cromagnon.some((s) => s.finds.some((f) => f.what === 'Aurignacian'))).toBe(true)
  })

  it('have spans that run forwards, on the globe', () => {
    for (const s of sites) for (const f of s.finds) expect(f.from).toBeGreaterThanOrEqual(f.to)
    for (const s of [...sites, ...dated]) expect(inBox(s, -180, 180, -60, 85), s.name).toBe(true)
  })
})

it('formats spans as closely as they are known', () => {
  expect(formatSpan({ from: 45_210, to: 40_020 })).toBe('45,200–40,000 years ago')
  expect(formatSpan({ from: 3_200_000, to: 2_900_000 })).toBe('3.2–2.9 million years ago')
  expect(formatSpan({ from: 1_800_000, to: 126_000 })).toBe('1.8 million–126,000 years ago')
  expect(formatSpan({ from: 14_020, to: 13_980 })).toBe('about 14,000 years ago')
})

it('counts a find at both ends of its span', () => {
  expect(spansMoment({ from: 200, to: 100 }, 200)).toBe(true)
  expect(spansMoment({ from: 200, to: 100 }, 99)).toBe(false)
})
