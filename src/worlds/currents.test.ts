/**
 * The ocean currents on Earth's own geography (ETOPO heights,
 * public/data/earth), checked against what is measured: the subtropical
 * gyres turning clockwise in the north and anticlockwise in the south, each
 * carrying tens of sverdrups (Sverdrup balance from the observed winds gives
 * ~30 Sv across the North Atlantic at 32° N, Leetmaa, Niiler & Stommel 1977;
 * the Florida Current carries ~32 Sv, Baringer & Larsen 2001), squeezed against the western side of each ocean (Stommel
 * 1948), the Antarctic Circumpolar Current running east (Earth's: 137–173 Sv,
 * Donohue et al. 2016) and the Indonesian Throughflow ~15 Sv (Gordon et al.
 * 2010) out of the Pacific.
 *
 * Known gaps, from these numbers: with a flat bottom and no eddies the
 * Circumpolar Current comes out at about a third of Earth's, and at this
 * grid's ~220 km Panama's isthmus is not quite closed, so a few Sv pass
 * round South America that Earth doesn't let through.
 */
import { describe, expect, it } from 'vitest'
import { currentAt, currentKind, currentsGrid, oceanCurrents } from './currents'
import { icosphere, latLonToVector, nearestCell } from './grid'
import { DEFAULT_PARAMS, derive } from './params'
import { earthHeights } from './testData'
import { currentLines } from './vectors'

const SV = 1e6
const params = { seed: 'Earth', ...DEFAULT_PARAMS }
const world = icosphere(6)
const currents = oceanCurrents(world, earthHeights(world), derive(params), params.dayHours)!
const grid = currentsGrid()

const cellAt = (lat: number, lon: number) => nearestCell(grid, ...latLonToVector(lat, lon))
const latOf = (cell: number) => (Math.asin(grid.xyz[3 * cell + 2]) * 180) / Math.PI
const lonOf = (cell: number) =>
  (Math.atan2(grid.xyz[3 * cell + 1], grid.xyz[3 * cell]) * 180) / Math.PI

/** ψ (Sv) along a latitude, over the sea cells between two longitudes, west to east. */
function section(lat: number, west: number, east: number) {
  const points: { lon: number; psi: number }[] = []
  for (let lon = west; lon <= east; lon += 1) {
    const cell = cellAt(lat, lon)
    if (currents.sea[cell]) points.push({ lon, psi: currents.psi[cell] / SV })
  }
  return points
}

/** The gyre's transport across a section: its extreme ψ against ψ at the eastern coast. */
function gyre(lat: number, west: number, east: number) {
  const points = section(lat, west, east)
  const coast = points[points.length - 1].psi
  const extreme = points.reduce((a, b) =>
    Math.abs(b.psi - coast) > Math.abs(a.psi - coast) ? b : a,
  )
  return { transport: extreme.psi - coast, lon: extreme.lon, west: points[0].lon }
}

/** The transport round the landmass whose coast holds a cell inside a box. */
function around(inside: (lat: number, lon: number) => boolean) {
  const found = currents.around.filter((a) => inside(latOf(a.cell), lonOf(a.cell)))
  expect(found).toHaveLength(1)
  return found[0].transport / SV
}

describe('ocean currents on Earth', () => {
  it('turns the subtropical gyres clockwise in the north and anticlockwise in the south', () => {
    const northAtlantic = gyre(30, -80, -10).transport
    const northPacific = gyre(30, -230, -117).transport // from Japan to Baja
    const southAtlantic = gyre(-30, -48, 15).transport
    const southPacific = gyre(-30, -180, -72).transport
    expect(northAtlantic).toBeGreaterThan(10)
    expect(northAtlantic).toBeLessThan(45)
    expect(northPacific).toBeGreaterThan(15)
    expect(northPacific).toBeLessThan(60)
    expect(southAtlantic).toBeLessThan(-7)
    expect(southAtlantic).toBeGreaterThan(-40)
    expect(southPacific).toBeLessThan(-10)
    expect(southPacific).toBeGreaterThan(-60)
  })

  it('crowds each gyre against the western side of its ocean', () => {
    // The Gulf Stream: the gyre's strongest return flow lies by the American coast.
    const { lon, west } = gyre(30, -80, -10)
    expect(lon - west).toBeLessThan(10)
    // And it runs fast and poleward there, slow and equatorward in the interior.
    const gulf = currentAt(currents, ...latLonToVector(33, -78))!
    const interior = currentAt(currents, ...latLonToVector(30, -40))!
    expect(currentKind(gulf[0], gulf[1], 33)).toBe('warm')
    expect(interior[1]).toBeLessThan(0)
    expect(Math.hypot(...gulf)).toBeGreaterThan(5 * Math.hypot(...interior))
  })

  it('carries water east round Antarctica, and out of the Pacific past Australia', () => {
    const acc = around((lat) => lat < -60)
    expect(acc).toBeGreaterThan(30)
    expect(acc).toBeLessThan(200)
    const throughflow = around((lat, lon) => lat > -45 && lat < -10 && lon > 110 && lon < 155)
    expect(throughflow).toBeLessThan(-7)
    expect(throughflow).toBeGreaterThan(-30)
  })

  it('has no currents on a tidally locked world', () => {
    const locked = { ...derive(params), tidallyLocked: true }
    expect(oceanCurrents(world, earthHeights(world), locked, params.dayHours)).toBeNull()
  })

  it('draws warm and cold currents as lines', () => {
    const lines = currentLines(currents)
    const kinds = new Set(lines.features.map((f) => f.properties.kind))
    expect(kinds).toEqual(new Set(['warm', 'cold', 'neutral']))
    for (const f of lines.features) expect(f.geometry.coordinates.length).toBeGreaterThan(1)
  })
})
