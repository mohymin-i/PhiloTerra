/**
 * Rivers wearing a world's land down through its history, and where the
 * rock they carry away settles.
 *
 * Erosion follows the stream-power law, E = K Q^m S^n (Howard & Kerby
 * 1983; Whipple & Tucker 1999, JGR 104): a river cuts down faster the more
 * water it carries (Q) and the steeper it runs (S). Rivers' concavity puts
 * m/n near 0.5 (Harel, Mudd & Attal 2016, Geomorphology 268: 0.51 ± 0.14
 * worldwide), and erosion measured with cosmogenic ¹⁰Be rises with slope
 * faster than linearly (n > 1, the same study; Portenga & Bierman 2011, GSA
 * Today 21, found slope the strongest control), so here n = 2 and m = 1:
 * steep ranges wear down hundreds of times faster than old, flat
 * lowlands, while gentle plateaus between steep edges last. Rock worn away thins the
 * crust, and isostasy lifts back all but ~14% of it (as in tectonics.ts),
 * so the surface falls far more slowly than rock is removed. The law is
 * solved implicitly from the coast upstream (Braun & Willett 2013,
 * Geomorphology 180), which keeps 5-million-year steps stable.
 *
 * The history doesn't depend on the planet's climate settings (they redraw
 * its climate at once), so its rivers carry Earth's runoff by latitude.
 *
 * How readily rock wears away depends on what it is (rocks.ts): soft
 * sediments go up to four times as fast as granite, so hard provinces come
 * to stand above the soft ones around them.
 *
 * What rivers carry fills closed basins up to their outlets, then reaches
 * the sea, where it builds the continental shelf out to its usual depth;
 * what the shelves near a river's mouth can't hold goes to the deep sea,
 * where trenches take it down with the ocean floor.
 */
import type { Grid } from './grid'
import { HOLLOW_DEPTH, drainage, openSea } from './hydrology'
import { CRUST, ISOSTATIC_FACTOR } from './tectonics'

/**
 * Earth's runoff from land by latitude, mm a year, in 5° bands from the
 * equator, both hemispheres together: TerraClimate's 1991–2020 normals
 * (Abatzoglou et al. 2018; public/data/climate), with potential evaporation
 * by Hargreaves & Samani (1985) and the Budyko–Fu curve of hydrology.ts. It
 * adds up to ~36,500 km³ a year, against the ~37,300 km³ Earth's rivers and
 * ice deliver to the sea (Dai & Trenberth 2002, J. Hydrometeorol. 3);
 * erosion.test.ts recomputes it from the data.
 */
export const EARTH_RUNOFF_MM = [
  874, 535, 297, 195, 142, 131, 111, 119, 154, 186, 217, 212, 189, 163, 161, 182, 99, 51,
]
/**
 * How readily rivers erode, for E (m a year) = K Q (m³ a year) S². Tuned:
 * slopes between cells ~110 km apart are far gentler than a river's own,
 * so values of K measured along channels don't carry over. Instead it is
 * set so a world's land ends up with Earth's spread of heights at this
 * grid's scale (ETOPO without the ice sheets: mean 646 m, 19.5% above 1 km,
 * 5.2% above 2 km; history.test.ts checks it). Ranges then wear down at a
 * few hundred metres per million years and lowlands at about a metre,
 * within the spread of ¹⁰Be erosion rates (Portenga & Bierman 2011), and
 * rivers carry ~8 Gt of sediment a year to the sea; Earth's carried ~14
 * before people (Syvitski et al. 2005, Science 308).
 */
export const ERODIBILITY = 2.4e-10
/** The shelf break's depth, m: about 133 m worldwide (Encyclopaedia Britannica, “Shelf break”). */
export const SHELF_DEPTH = 133
/** How far a river's sediment spreads over the shelf from its mouth, in cells (~110 km each). */
const SHELF_REACH = 3

/** Each cell's runoff, mm a year, by grid (it depends only on latitude). */
const runoffs = new WeakMap<Grid, Float64Array>()

/** Runoff from land at a latitude (its sine), mm a year. */
export function runoffAt(sinLat: number): number {
  const band = Math.abs((Math.asin(Math.max(-1, Math.min(1, sinLat))) * 180) / Math.PI) / 5 - 0.5
  const last = EARTH_RUNOFF_MM.length - 1
  if (band <= 0) return EARTH_RUNOFF_MM[0]
  if (band >= last) return EARTH_RUNOFF_MM[last]
  const b = Math.floor(band)
  return EARTH_RUNOFF_MM[b] + (band - b) * (EARTH_RUNOFF_MM[b + 1] - EARTH_RUNOFF_MM[b])
}

export interface Erosion {
  /** Rock worn off each cell over the step, m. */
  eroded: Float32Array
  /** Sediment laid down on each cell over the step, m. */
  deposited: Float32Array
  /** Rock worn away, sediment reaching the sea and sediment lost to the deep sea, m³ a year. */
  erodedRate: number
  toSeaRate: number
  lostRate: number
}

/**
 * One step of erosion on the heights of the moment (m from sea level):
 * only continental crust wears down or takes sediment (volcanic islands
 * have their own slow decay in history.ts).
 */
export function erode(
  grid: Grid,
  elevation: ArrayLike<number>,
  crust: Uint8Array,
  radiusKm: number,
  stepMyr: number,
  /** How readily each cell's rock wears away, against the land's average (rocks.ts); all alike without. */
  rock?: ArrayLike<number>,
): Erosion {
  const { count, offsets, neighbors } = grid
  const radius = radiusKm * 1000
  // Cells are all close to the same size.
  const cellArea = (4 * Math.PI * radius ** 2) / count
  const length = grid.spacing * radius
  const years = stepMyr * 1e6
  const f = ISOSTATIC_FACTOR
  // A basin sunk below sea level with no way to the ocean is a hollow,
  // which its rivers fill, not the sea.
  const sea = openSea(grid, elevation, crust)
  const { filled, via, order } = drainage(grid, elevation, sea)
  const inHollow = (c: number) => filled[c] - elevation[c] > HOLLOW_DEPTH

  // What each river carries, m³ a year.
  let runoff = runoffs.get(grid)
  if (!runoff) {
    runoff = new Float64Array(count)
    for (let c = 0; c < count; c++) runoff[c] = runoffAt(grid.xyz[3 * c + 2])
    runoffs.set(grid, runoff)
  }
  const discharge = new Float64Array(count)
  for (const c of order) discharge[c] = (runoff[c] / 1000) * cellArea
  for (let i = order.length - 1; i >= 0; i--) {
    const d = via[order[i]]
    if (d >= 0 && !sea[d]) discharge[d] += discharge[order[i]]
  }

  // Each cell cuts down towards the one it drains into, already lowered
  // (the sea, or a hollow's level, stays put): with x = new height − that
  // base, x + F x² = old height − base, F = f K Q Δt / L².
  const eroded = new Float32Array(count)
  const lowered = new Float64Array(count)
  for (const c of order) {
    lowered[c] = elevation[c]
    const d = via[c]
    if (d < 0 || crust[c] !== CRUST.continental || inHollow(c)) continue
    const base = sea[d] ? 0 : inHollow(d) ? filled[d] : lowered[d]
    const drop = elevation[c] - base
    const F = (f * ERODIBILITY * (rock ? rock[c] : 1) * discharge[c] * years) / length ** 2
    if (drop <= 0 || F <= 0) continue
    lowered[c] = base + (Math.sqrt(1 + 4 * F * drop) - 1) / (2 * F)
    eroded[c] = (elevation[c] - lowered[c]) / f
  }

  // Sediment goes downstream, filling hollows up to their outlets, and
  // what reaches the coast spreads over the shelf (continental crust under
  // the sea) near the mouth; past the shelf's edge it is lost to the deep sea.
  const deposited = new Float32Array(count)
  const carried = new Float64Array(count)
  const atMouth = new Float64Array(count)
  let erodedTotal = 0
  let lost = 0
  for (let c = 0; c < count; c++) {
    carried[c] = eroded[c] * cellArea
    erodedTotal += carried[c]
  }
  for (let i = order.length - 1; i >= 0; i--) {
    const c = order[i]
    if (carried[c] <= 0) continue
    if (crust[c] === CRUST.continental && inHollow(c)) {
      const laid = Math.min(carried[c], ((filled[c] - elevation[c]) / f) * cellArea)
      deposited[c] += laid / cellArea
      carried[c] -= laid
    }
    const d = via[c]
    if (d < 0) lost += carried[c]
    else if (sea[d]) atMouth[d] += carried[c]
    else carried[d] += carried[c]
  }
  let toSea = 0
  const seen = new Int32Array(count).fill(-1)
  let ring: number[] = []
  for (let s = 0; s < count; s++) {
    if (atMouth[s] <= 0) continue
    toSea += atMouth[s]
    let left = atMouth[s]
    seen[s] = s
    ring = [s]
    for (let r = 0; r <= SHELF_REACH && left > 0 && ring.length; r++) {
      const next: number[] = []
      for (const q of ring) {
        const depth = -(elevation[q] + f * deposited[q])
        if (left > 0 && crust[q] === CRUST.continental && depth > SHELF_DEPTH) {
          const laid = Math.min(left, ((depth - SHELF_DEPTH) / f) * cellArea)
          deposited[q] += laid / cellArea
          left -= laid
        }
        for (let k = offsets[q]; k < offsets[q + 1]; k++) {
          const n = neighbors[k]
          if (seen[n] === s || !sea[n] || crust[n] !== CRUST.continental) continue
          seen[n] = s
          next.push(n)
        }
      }
      ring = next
    }
    lost += left
  }

  return {
    eroded,
    deposited,
    erodedRate: erodedTotal / years,
    toSeaRate: toSea / years,
    lostRate: lost / years,
  }
}
