/**
 * Where a world's rain goes at one moment of its history: how much the land
 * gives back to the air and how much runs off, which way the water flows,
 * where it gathers in lakes, and how much each river carries.
 *
 * Water balance: how much of its rain a place evaporates again depends on
 * how wet it is against how much it could evaporate, φ = potential
 * evaporation / rain, by Budyko's curve in Fu's form, E/P = 1 + φ − (1 +
 * φ^ω)^(1/ω) (Fu 1981; Zhang et al. 2004, Water Resour. Res. 40), with
 * ω = 2.6, which matches Budyko's own curve fitted to the world's rivers.
 * The rest runs off. Much of that evaporation is plants drawing water up
 * from their roots, and ω rises with the share of the ground they cover, as
 * 2.36 × cover + 1.16 over 26 of the world's big river basins (Li et al.
 * 2013, Water Resour. Res. 49), so a world without life has ω = 1.16.
 *
 * Flow: a priority flood (Barnes, Lehman & Mulla 2014, Comput. Geosci. 62)
 * spreads from the sea over the land, lowest ground first, so each cell
 * drains towards the neighbour the flood reached it from, and every hollow
 * fills to the level of its lowest outlet.
 *
 * Lakes: water gathering in a hollow spreads into a lake until the lake's
 * own evaporation takes all that flows in, or it fills to the brim and
 * spills (the lake's water balance, as in Mason, Guzkowska & Rapley 1994,
 * Climatic Change 27). In a dry basin the lake stays small and has no
 * outlet, so it turns salty (the Dead Sea, the Great Salt Lake); in a wet
 * one it overflows and its river runs on.
 */
import type { Grid } from './grid'
import { CRUST, Heap } from './tectonics'

/** Budyko's curve in Fu's form: ω with Earth's plants, and on bare ground (see above). */
const BUDYKO_OMEGA = 2.6
const BARE_OMEGA = 1.16
/** How much higher than the flood's last step a cell is raised, m, so filled hollows still slope to their outlet. */
const FLOOD_STEP = 1e-4
/** Filled this far above the ground, m, a cell lies in a hollow (more than the flood's slope adds). */
export const HOLLOW_DEPTH = 0.5
const YEAR_SECONDS = 365.25 * 86400

/** Which way the land drains, from a priority flood from the sea. */
export interface Drainage {
  /** Each land cell's level with hollows filled to their outlets, m. */
  filled: Float64Array
  /** The cell each land cell drains into (−1 at sea, and at a dry world's lowest point). */
  via: Int32Array
  /** Land cells in the order the flood reached them, each after the cell it drains into. */
  order: number[]
  /** A world with no sea drains to its lowest cell (−1 when there is sea). */
  lowest: number
}

/**
 * The open sea: water joined to ocean floor. Continental crust sunk below
 * sea level with no way through to it is a closed basin, which is land: on
 * Earth such basins lie dry (Death Valley, the Qattara Depression) or hold
 * what lake their rivers can fill (the Dead Sea), and in time sediment
 * fills them. Remnants of an ocean walled in by continents keep their ocean
 * floor, and stay seas (the Caspian's south basin, the Black Sea).
 */
export function openSea(grid: Grid, elevation: ArrayLike<number>, crust: Uint8Array): Uint8Array {
  const { count, offsets, neighbors } = grid
  const sea = new Uint8Array(count)
  const stack: number[] = []
  for (let c = 0; c < count; c++) {
    if (elevation[c] <= 0 && crust[c] === CRUST.oceanic) {
      sea[c] = 1
      stack.push(c)
    }
  }
  while (stack.length) {
    const c = stack.pop()!
    for (let k = offsets[c]; k < offsets[c + 1]; k++) {
      const n = neighbors[k]
      if (sea[n] || elevation[n] > 0) continue
      sea[n] = 1
      stack.push(n)
    }
  }
  return sea
}

/**
 * The flood (Barnes, Lehman & Mulla 2014): from the coasts inland, lowest
 * ground first, so each cell drains towards the neighbour the flood reached
 * it from and every hollow fills to its lowest outlet. A world with no sea
 * drains to its lowest point. The sea is everywhere below sea level unless
 * `sea` says otherwise (see `openSea`).
 */
export function drainage(
  grid: Grid,
  elevation: ArrayLike<number>,
  sea: ArrayLike<number> | null = null,
): Drainage {
  const { count, offsets, neighbors } = grid
  const filled = new Float64Array(count)
  const via = new Int32Array(count).fill(-1)
  const reached = new Uint8Array(count)
  const order: number[] = []
  const heap = new Heap()
  let lowest = -1
  for (let c = 0; c < count; c++) {
    if (sea ? sea[c] : elevation[c] <= 0) {
      reached[c] = 1
      heap.push(0, c)
    } else if (lowest < 0 || elevation[c] < elevation[lowest]) lowest = c
  }
  if (heap.size) lowest = -1
  else if (lowest >= 0) {
    reached[lowest] = 1
    filled[lowest] = elevation[lowest]
    order.push(lowest)
    heap.push(filled[lowest], lowest)
  }
  while (heap.size) {
    const [level, c] = heap.pop()
    for (let k = offsets[c]; k < offsets[c + 1]; k++) {
      const n = neighbors[k]
      if (reached[n]) continue
      reached[n] = 1
      filled[n] = Math.max(elevation[n], level + FLOOD_STEP)
      via[n] = c
      order.push(n)
      heap.push(filled[n], n)
    }
  }
  return { filled, via, order, lowest }
}

/**
 * The share of its rain a place evaporates again, from its potential
 * evaporation and rain (any one unit), with plants on it or none.
 */
export function evaporatedShare(potential: number, rain: number, life = true): number {
  if (rain <= 0) return 1
  const omega = life ? BUDYKO_OMEGA : BARE_OMEGA
  const phi = potential / rain
  if (!Number.isFinite(phi)) return 1
  // 1 + φ − (1 + φ^ω)^(1/ω), written so it stays exact where it is dry: as
  // written there, φ^ω cancels against itself (over 1 from φ ≈ 10⁶, NaN once
  // φ^ω overflows), so for φ > 1 it is 1 − φ((1 + φ^−ω)^(1/ω) − 1).
  if (phi <= 1) return 1 + phi - Math.exp(Math.log1p(phi ** omega) / omega)
  return 1 - phi * Math.expm1(Math.log1p(phi ** -omega) / omega)
}

export interface Hydrology {
  /** Rain that runs off each land cell in a year, mm (0 at sea). */
  runoff: Float32Array
  /** The cell each land cell's water flows into (−1 at sea, and in lakes with no outlet). */
  downstream: Int32Array
  /** Water flowing out of each land cell, m³/s: what its river carries. */
  discharge: Float32Array
  /** Lake surface, m above sea level, where a lake covers the cell (NaN elsewhere). */
  lakeLevel: Float32Array
  /** 1 where the lake overflows (fresh water), 2 where it has no outlet (salt). */
  lake: Uint8Array
  /** All the land's runoff, m³/s, for checking against Earth. */
  totalRunoff: number
}

export function hydrology(
  grid: Grid,
  elevation: Int16Array,
  rain: Float32Array,
  evaporation: Float32Array,
  radiusKm: number,
  life = true,
): Hydrology {
  const { count, offsets, neighbors } = grid
  // Cells are all close to the same size; mm a year over one, in m³/s.
  const cellArea = (4 * Math.PI * (radiusKm * 1000) ** 2) / count
  const toFlow = cellArea / 1000 / YEAR_SECONDS

  const runoff = new Float32Array(count)
  /** What turning a cell of land into lake costs in water, m³/s: open water evaporates more. */
  const lakeLoss = new Float32Array(count)
  let totalRunoff = 0
  for (let c = 0; c < count; c++) {
    if (elevation[c] <= 0) continue
    const evaporated = rain[c] * evaporatedShare(evaporation[c], rain[c], life)
    runoff[c] = rain[c] - evaporated
    lakeLoss[c] = Math.max(0, evaporation[c] - evaporated) * toFlow
    totalRunoff += runoff[c] * toFlow
  }

  const { filled, via, order, lowest } = drainage(grid, elevation)

  // Hollows: cells the flood filled above the ground, each joined to the
  // cell where it entered (the hollow's outlet, its lowest point on the rim
  // side), in the order the flood reached them. The lowest point of a world
  // without sea is a hollow with no way out.
  const outlet = new Int32Array(count).fill(-1)
  const members = new Map<number, number[]>()
  for (const c of order) {
    if (filled[c] - elevation[c] <= HOLLOW_DEPTH && c !== lowest) continue
    const d = via[c]
    const o = d >= 0 && outlet[d] >= 0 ? outlet[d] : c
    outlet[c] = o
    if (o === c) members.set(c, [c])
    else members.get(o)!.push(c)
  }

  // Water flows down the flood's paths, from the last cell it reached back
  // to the coast, so each cell has everything upstream of it by its turn.
  // At a hollow's outlet the water that has gathered in it is known: it
  // floods the lowest ground until the lake evaporates all of it or, filled
  // to the brim, spills on.
  const lakeLevel = new Float32Array(count).fill(NaN)
  const lake = new Uint8Array(count)
  const gathered = new Float64Array(count)
  const spills = new Float64Array(count)
  for (let c = 0; c < count; c++) gathered[c] = runoff[c] * toFlow
  for (let i = order.length - 1; i >= 0; i--) {
    const c = order[i]
    let out = gathered[c]
    const hollow = outlet[c] === c ? members.get(c)! : null
    if (hollow) {
      hollow.sort((a, b) => elevation[a] - elevation[b])
      let left = out
      const flooded: number[] = []
      for (const m of hollow) {
        if (left < lakeLoss[m] / 2) break
        flooded.push(m)
        left -= lakeLoss[m]
      }
      const overflows = flooded.length === hollow.length && left > 0 && c !== lowest
      for (const m of flooded) {
        lake[m] = overflows ? 1 : 2
        lakeLevel[m] = overflows ? filled[c] : elevation[flooded.at(-1)!]
      }
      out = overflows ? left : 0
      spills[c] = out
    }
    if (via[c] >= 0 && elevation[via[c]] > 0) gathered[via[c]] += out
  }

  // Which way each cell drains: down the flood's paths, except in a basin
  // with no outlet, where the dry ground drains to its lake (a flood from
  // the lake over the rest of the hollow, lowest first).
  const downstream = new Int32Array(count).fill(-1)
  for (let c = 0; c < count; c++) if (elevation[c] > 0) downstream[c] = via[c]
  for (const [o, hollow] of members) {
    if (spills[o] > 0 || lake[o] === 1) continue
    const inside = new Set(hollow)
    const local = new Heap()
    for (const m of hollow) {
      if (lake[m]) {
        downstream[m] = -1
        local.push(elevation[m], m)
        inside.delete(m)
      }
    }
    if (local.size === 0) {
      // No lake at all (too dry): the water sinks in at the lowest point.
      const bottom = hollow[0]
      downstream[bottom] = -1
      local.push(elevation[bottom], bottom)
      inside.delete(bottom)
    }
    while (local.size) {
      const [, c] = local.pop()
      for (let k = offsets[c]; k < offsets[c + 1]; k++) {
        const n = neighbors[k]
        if (!inside.has(n)) continue
        inside.delete(n)
        downstream[n] = c
        local.push(elevation[n], n)
      }
    }
  }

  // What each cell's river carries, along those paths (lakes with no
  // outlet keep what reaches them; overflowing ones pass on what they don't
  // evaporate).
  const discharge = new Float32Array(count)
  const waiting = new Uint32Array(count)
  for (let c = 0; c < count; c++) {
    const d = downstream[c]
    if (d >= 0 && elevation[d] > 0) waiting[d]++
  }
  const ready: number[] = []
  for (let c = 0; c < count; c++) if (elevation[c] > 0 && waiting[c] === 0) ready.push(c)
  const flow = Float64Array.from(runoff, (r) => r * toFlow)
  while (ready.length) {
    const c = ready.pop()!
    let out = flow[c]
    if (lake[c] === 1) out = outlet[c] === c ? spills[c] : out
    discharge[c] = lake[c] === 2 ? 0 : out
    const d = downstream[c]
    if (d < 0 || elevation[d] <= 0) continue
    if (lake[c] !== 2) flow[d] += out
    if (--waiting[d] === 0) ready.push(d)
  }

  return { runoff, downstream, discharge, lakeLevel, lake, totalRunoff }
}
