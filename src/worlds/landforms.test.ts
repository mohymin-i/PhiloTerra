import { describe, expect, it } from 'vitest'
import { LAYERS } from '../layers/registry'
import { layerSupports } from '../layers/types'
import { DEFAULT_UNITS, UNIT_SYSTEMS } from '../lib/units'
import { EARTH_ANALOGS, analogTarget, explain } from './explain'
import { cellLatLon, icosphere, latLonToVector, nearestCell } from './grid'
import { history, type Frame } from './history'
import { LANDFORM_KINDS, landformAt, landforms, type LandformKind } from './landforms'
import { plateName } from './names'
import { DEFAULT_PARAMS } from './params'
import type { Probe } from './probe'
import { CRUST, buildWorld, classifyBoundaries, type Plate } from './tectonics'

const grid = icosphere(5)
const radiusKm = 6371
const lat = new Float64Array(grid.count)
const lon = new Float64Array(grid.count)
for (let c = 0; c < grid.count; c++) ({ lat: lat[c], lon: lon[c] } = cellLatLon(grid, c))
const cellAt = (la: number, lo: number) => nearestCell(grid, ...latLonToVector(la, lo))

interface Ground {
  continental?: boolean
  thicknessKm?: number
  ageMyr?: number
  elevation?: number
  volcanic?: number
}

/**
 * A toy world of two plates split along the 0° and 180° meridians (plate 0
 * west of 0°, plate 1 east), with `ground` setting the crust cell by cell.
 */
function toyFrame(
  plates: Plate[],
  ground: (la: number, lo: number) => Ground,
  hotspots: number[] = [],
) {
  const plate = new Uint8Array(grid.count)
  if (plates.length > 1) for (let c = 0; c < grid.count; c++) plate[c] = lon[c] >= 0 ? 1 : 0
  const frame: Frame = {
    ma: 0,
    plates,
    plate,
    crust: new Uint8Array(grid.count),
    boundary: classifyBoundaries(grid, plates, plate, radiusKm).boundary,
    thicknessKm: new Uint8Array(grid.count),
    ageMyr: new Uint16Array(grid.count),
    elevation: new Int16Array(grid.count),
    volcanic: new Uint8Array(grid.count),
    rock: new Uint8Array(grid.count),
    hotspots,
  }
  for (let c = 0; c < grid.count; c++) {
    const g = { continental: false, ageMyr: 80, volcanic: 0, ...ground(lat[c], lon[c]) }
    frame.crust[c] = g.continental ? CRUST.continental : CRUST.oceanic
    frame.thicknessKm[c] = g.thicknessKm ?? (g.continental ? 39 : 7)
    frame.ageMyr[c] = g.ageMyr
    frame.elevation[c] = g.elevation ?? (g.continental ? 500 : -5000)
    frame.volcanic[c] = g.volcanic
  }
  return frame
}

const kindAt = (frame: Frame, la: number, lo: number) =>
  landformAt(frame, grid, cellAt(la, lo), radiusKm).kind

/** Kinds of the boundary cells on one side, in a box. */
function boundaryKinds(frame: Frame, side: number, box: (la: number, lo: number) => boolean) {
  const kinds = new Set<LandformKind>()
  for (let c = 0; c < grid.count; c++) {
    if (frame.boundary[c] && frame.plate[c] === side && box(lat[c], lon[c])) {
      kinds.add(landformAt(frame, grid, c, radiusKm).kind)
    }
  }
  return kinds
}

describe('reading landforms', () => {
  // Spinning in opposite directions about the poles, the plates close at
  // 0° and part at 180°, at ~5 cm a year on the equator.
  const omega = 0.004
  const spinning: Plate[] = [
    { pole: [0, 0, 1], omega, continentalShare: 0.3 },
    { pole: [0, 0, -1], omega, continentalShare: 0.3 },
  ]
  const near0 = (lo: number) => Math.abs(lo) < 30
  const near180 = (lo: number) => Math.abs(lo) > 150
  const frame = toyFrame(
    spinning,
    (la, lo) => {
      // Continents colliding on the equator at 0°.
      if (near0(lo) && Math.abs(la) < 15)
        return { continental: true, thicknessKm: 55, elevation: 3000 }
      // A continent east of 0° over ocean floor sinking under it.
      if (near0(lo) && la > 30 && la < 60) {
        return lo >= 0 ? { continental: true, thicknessKm: 50, elevation: 2000 } : { ageMyr: 100 }
      }
      // Old ocean floor sinking under young floor with volcanoes on it.
      if (near0(lo) && la < -30 && la > -60)
        return lo >= 0 ? { ageMyr: 20, volcanic: 10 } : { ageMyr: 120 }
      // A continent being pulled apart at 180°.
      if (near180(lo) && la > 30 && la < 60) return { continental: true }
      // Young floor at the ridge at 180°, but old floor in the far south,
      // where the plates have only begun to part.
      if (near180(lo)) return la < -30 ? { ageMyr: 150 } : { ageMyr: 0, elevation: -2600 }
      // Far from both boundaries: a continent with an old range, an ancient
      // core and young crust on its edge, a shelf, and volcanoes.
      if (la > 0 && la < 40 && lo > 80 && lo < 100) {
        if (la < 10) return { continental: true, ageMyr: 50 }
        if (la < 20) return { continental: true, ageMyr: 2500 }
        if (la < 30) return { continental: true, ageMyr: 2500, thicknessKm: 46, elevation: 1500 }
        return { continental: true, ageMyr: 2500, elevation: -80 }
      }
      if (Math.abs(la + 45) < 5 && Math.abs(lo + 120) < 5) return { volcanic: 30, elevation: 1000 }
      if (Math.abs(la - 50) < 5 && Math.abs(lo - 120) < 5) {
        return { continental: true, ageMyr: 2500, volcanic: 5 }
      }
      if (Math.abs(la + 20) < 5 && Math.abs(lo + 90) < 5) return { volcanic: 12 }
      return {}
    },
    [cellAt(-45, -120), cellAt(50, 120)],
  )

  it('finds continents colliding, and arcs and trenches where ocean floor sinks', () => {
    expect(kindAt(frame, 0, 3)).toBe('collision')
    expect(kindAt(frame, 0, -3)).toBe('collision')
    expect(kindAt(frame, 45, 3)).toBe('continental-arc')
    expect(boundaryKinds(frame, 0, (la, lo) => la > 35 && la < 55 && near0(lo))).toEqual(
      new Set(['trench']),
    )
    // Ocean meeting ocean: the older floor sinks and the younger carries the arc.
    expect(kindAt(frame, -45, 3)).toBe('island-arc')
    expect(boundaryKinds(frame, 0, (la, lo) => la < -35 && la > -55 && near0(lo))).toEqual(
      new Set(['trench']),
    )
  })

  it('gives the rate the plates meet at and how far off the boundary is', () => {
    const arc = landformAt(frame, grid, cellAt(0, 3), radiusKm)
    expect(arc.otherPlate).toBe(0)
    // Both plates move ~2.5 cm a year at the equator, towards each other.
    expect(arc.rateCmPerYear).toBeGreaterThan(4)
    expect(arc.rateCmPerYear).toBeLessThan(6)
    // Two cells off on this coarse grid (~220 km apart).
    expect(arc.distanceKm! / (grid.spacing * radiusKm)).toBeCloseTo(2, 6)
  })

  it('finds ridges and rifts where plates part', () => {
    expect(boundaryKinds(frame, 1, (la, lo) => Math.abs(la) < 20 && near180(lo))).toEqual(
      new Set(['ridge']),
    )
    expect(boundaryKinds(frame, 1, (la, lo) => la > 35 && la < 55 && near180(lo))).toEqual(
      new Set(['rift']),
    )
    // A ridge's floor is young: old floor just starting to part isn't one.
    expect(boundaryKinds(frame, 1, (la, lo) => la < -40 && la > -70 && near180(lo))).toEqual(
      new Set(['abyssal']),
    )
  })

  it('reads ground away from the boundaries by its crust and volcanoes', () => {
    expect(kindAt(frame, 5, 90)).toBe('accreted')
    expect(kindAt(frame, 15, 90)).toBe('craton')
    expect(kindAt(frame, 25, 90)).toBe('old-mountains')
    expect(kindAt(frame, 35, 90)).toBe('shelf')
    expect(kindAt(frame, -45, -120)).toBe('hotspot-island')
    expect(kindAt(frame, 50, 120)).toBe('hotspot-continent')
    expect(kindAt(frame, -20, -90)).toBe('seamounts')
    expect(kindAt(frame, -10, -60)).toBe('abyssal')
  })

  it('goes by the spot’s own height where its cell is half land, half sea', () => {
    // A spot under the sea at the foot of the colliding ranges.
    expect(landformAt(frame, grid, cellAt(0, 3), radiusKm, -500).kind).toBe('shelf')
  })

  it('finds faults where plates slide past each other', () => {
    // Spinning about an axis in the boundary's plane, they move along it.
    const sliding = toyFrame(
      [
        { pole: [0, 1, 0], omega, continentalShare: 0 },
        { pole: [0, -1, 0], omega, continentalShare: 0 },
      ],
      () => ({}),
    )
    expect(boundaryKinds(sliding, 0, (la) => Math.abs(la) < 60)).toEqual(new Set(['transform']))
  })

  it('finds giant shield volcanoes on a planet in one piece', () => {
    const lid = toyFrame([{ pole: [0, 0, 1], omega: 0, continentalShare: 0.3 }], (la) =>
      la > 60 ? { volcanic: 150, elevation: 15000 } : { continental: la > 0, ageMyr: 3000 },
    )
    expect(kindAt(lid, 80, 0)).toBe('shield-volcano')
    expect(kindAt(lid, 30, 0)).toBe('craton')
  })
})

describe('the landforms of a world', () => {
  const world = buildWorld({ seed: 'Cthonia', ...DEFAULT_PARAMS }, grid)
  const frames = [...history(world)]

  it('divide its surface about as plate tectonics would', () => {
    const kinds = landforms(frames.at(-1)!, grid, world.radiusKm)
    const share = (...k: LandformKind[]) => kinds.filter((x) => k.includes(x)).length / kinds.length
    // Ocean floor away from the boundaries is the commonest ground.
    expect(share('abyssal')).toBeGreaterThan(0.25)
    // Boundaries are narrow bands, though the grid's are ragged.
    expect(share('ridge', 'trench', 'transform', 'rift')).toBeLessThan(0.3)
    for (const k of ['ridge', 'trench', 'continental-arc', 'craton', 'shelf'] as const) {
      expect(share(k), k).toBeGreaterThan(0)
    }
  })
})

describe('explaining a landform', () => {
  const probe = (kind: LandformKind, plateCount = 12): Probe => ({
    elevation: kind === 'trench' ? -8000 : 1200,
    crust: 'continental',
    thicknessKm: 45,
    rock: 'Basalt',
    ageMyr: 2100,
    plate: 3,
    plateCount,
    speedCmPerYear: 4.2,
    heading: 45,
    boundary: null,
    landform: { kind, otherPlate: 5, rateCmPerYear: 3.1, distanceKm: 220 },
    place: {},
    volcanicM: 4000,
    through: { ma: [0], elevation: [1200] },
  })
  const name = (plate: number) => plateName('Cthonia', plate)

  it('has words for every landform, in every unit system', () => {
    for (const kind of LANDFORM_KINDS) {
      for (const { units } of Object.values(UNIT_SYSTEMS)) {
        const { title, text } = explain(probe(kind), name, units)
        expect(title.length, kind).toBeGreaterThan(5)
        expect(text, kind).not.toMatch(/undefined|NaN|\bnull\b/)
      }
    }
    const trench = explain(probe('trench'), name, DEFAULT_UNITS).text
    expect(trench).toContain(`the ${name(5)} Plate`)
    expect(trench).toContain('8,000 m below sea level')
  })

  it('explains a planet in one piece as one', () => {
    expect(explain(probe('craton', 1), name, DEFAULT_UNITS).title).toBe('A planet in one piece')
    expect(explain(probe('shield-volcano', 1), name, DEFAULT_UNITS).title).toBe(
      'A giant shield volcano',
    )
  })

  it('names plates the same way every time, and differently from each other', () => {
    expect(plateName('Cthonia', 3)).toBe(plateName('Cthonia', 3))
    const names = new Set(Array.from({ length: 12 }, (_, i) => plateName('Cthonia', i)))
    expect(names.size).toBeGreaterThan(10)
  })
})

describe('Earth look-alikes', () => {
  it('exist for every landform, and fly to real places with real layers', () => {
    const ids = new Set(LAYERS.map((l) => l.id))
    for (const kind of LANDFORM_KINDS) {
      const analogs = EARTH_ANALOGS[kind]
      expect(analogs.length, kind).toBeGreaterThan(0)
      for (const a of analogs) {
        expect(Math.abs(a.lat)).toBeLessThanOrEqual(90)
        expect(Math.abs(a.lon)).toBeLessThanOrEqual(180)
        expect(a.zoom).toBeGreaterThanOrEqual(3)
        expect(a.zoom).toBeLessThanOrEqual(10)
        const t = analogTarget(a)
        for (const id of a.layers) {
          expect(ids.has(id), `${a.name}: unknown layer ${id}`).toBe(true)
          expect(
            layerSupports(
              LAYERS.find((l) => l.id === id)!,
              t.year!,
            ),
          ).toBe(true)
        }
      }
    }
  })
})
