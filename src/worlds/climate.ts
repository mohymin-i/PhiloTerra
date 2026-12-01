/**
 * A world's climate at one moment of its history: monthly temperatures and
 * yearly rain for every cell, from standard simple models.
 *
 * Temperature: a seasonal energy-balance model on the sphere, after North,
 * Cahalan & Coakley (1981, Rev. Geophys. 19): each place gains sunlight
 * (daily-mean insolation for its latitude and season), loses heat to space
 * as A + B·T, and shares heat with its neighbours by diffusion (D); ice
 * reflects more sunlight. Oceans store heat in a ~50 m mixed layer, land
 * barely at all, so continents swing between seasons and oceans don't.
 * Heights then cool by the standard lapse rate.
 *
 * Rain: water vapour evaporates from the oceans (at Earth's measured rate,
 * scaled by how much vapour warm air can hold), rides the prevailing winds
 * of the planet's circulation cells, and rains out: most where air rises
 * (the equator's ITCZ, the polar fronts) and on windward slopes, least in
 * the subtropical highs and in the lee of mountains. Against Earth it gets
 * the global total, the ITCZ and the subtropics about right, but carries
 * too little vapour poleward, so high latitudes come out too dry; a moist
 * energy-balance transport (Frierson, Held & Zurita-Gotor 2007; Siler et
 * al. 2018) is the fix to come.
 */
import { icosphere, locate, nearestCell, type Grid } from './grid'
import type { Frame } from './history'
import { derive, GREENHOUSE_K, type WorldParams } from './params'

/** The Sun's output at 1 AU, W/m² (Kopp & Lean 2011). */
const SOLAR_CONSTANT = 1361
/**
 * Outgoing longwave radiation A + B·T (T in °C), heat transport D and
 * co-albedos (1 − albedo), as fitted to Earth by North, Cahalan & Coakley
 * (1981): W/m², W/m²/K, W/m²/K.
 */
const OLR_A = 203.3
const OLR_B = 2.09
const DIFFUSION = 0.649
const COALBEDO_A0 = 0.681
const COALBEDO_A2 = -0.202
const ICE_COALBEDO = 0.38
/** Ice and snow cover where it is colder than this, °C (Budyko's threshold). */
const ICE_BELOW = -10
/**
 * Heat capacities, J/m²/K: a 50 m ocean mixed layer (ρ c_p h), and land,
 * where the air column (~10⁷) holds most of it.
 */
const OCEAN_HEAT = 4.18e6 * 50
const LAND_HEAT = 1.0e7
/** How much colder it gets with height, K per km (the standard atmosphere). */
export const LAPSE_RATE = 6.5
/** Sea water freezes at about −1.8 °C. */
const SEA_FREEZES = -1.8
/**
 * Steps per year (half a day each: explicit steps on this grid are stable
 * below ~1 day even over land) and years run to settle into a repeating
 * seasonal cycle (the ocean mixed layer takes ~3 years to respond).
 */
const STEPS_PER_YEAR = 730
const SPIN_UP_YEARS = 10
/**
 * Evaporation from Earth's oceans, ~1,200 mm a year on average (Trenberth et
 * al. 2007, J. Hydrometeorol. 8), with a mean sea surface near 18 °C. Where
 * it happens follows how much vapour the air can hold (Clausius–Clapeyron,
 * ~7% more per kelvin), but the global total is limited by energy and rises
 * only ~2% per kelvin of warming (Held & Soden 2006, J. Climate 19).
 */
const OCEAN_EVAPORATION = 1200
const EARTH_SEA_SURFACE = 18
const EVAPORATION_PER_K = 0.02
/**
 * Share of the vapour leaving a cell that spreads evenly to all sides
 * rather than with the prevailing wind: passing storms (eddies) carry much
 * of the moisture towards the poles (Peixoto & Oort 1992). Tuned.
 */
const EDDY_SHARE = 0.6
/** Share of the rain on land that evaporates or transpires again (~65% on Earth). */
const LAND_RECYCLING = 0.6
/**
 * Share of the vapour rained out per grid step where air neither rises nor
 * sinks: vapour stays aloft ~8 days (Trenberth 1998) and winds carry it
 * ~5,000 km meanwhile, about 25 steps of this grid.
 */
const RAIN_OUT = 0.03

export interface Climate {
  /** Temperature at each cell's own height, °C: 12 months × cells, January first. */
  monthly: Float32Array
  /** Yearly precipitation, mm. */
  rain: Float32Array
  /** Covered by ice all year (ice sheets on land, sea ice at sea). */
  ice: Uint8Array
  /** The surface wind's direction: towards the east and the north (unit, per cell). */
  windEast: Float32Array
  windNorth: Float32Array
  /** Global means, for checking against Earth. */
  meanTemperature: number
  meanRain: number
  /**
   * 'runaway': nearer the star than the runaway greenhouse limit, where the
   * oceans boil away and this simple model no longer applies; 'snowball':
   * frozen over; otherwise 'temperate'.
   */
  regime: 'runaway' | 'snowball' | 'temperate'
}

/** Saturation vapour pressure over water, hPa (Bolton 1980): ~7% more per kelvin. */
export function saturationVapour(celsius: number): number {
  return 6.112 * Math.exp((17.67 * celsius) / (celsius + 243.5))
}

/**
 * Daily-mean sunlight at a latitude for the Sun's declination, W/m², for a
 * circular orbit (e.g. Hartmann, Global Physical Climatology, ch. 2).
 */
export function dailyInsolation(solar: number, latRad: number, decRad: number): number {
  const cosH = -Math.tan(latRad) * Math.tan(decRad)
  if (cosH >= 1) return 0 // polar night
  const h0 = cosH <= -1 ? Math.PI : Math.acos(cosH) // polar day
  return (
    (solar / Math.PI) *
    (h0 * Math.sin(latRad) * Math.sin(decRad) + Math.cos(latRad) * Math.cos(decRad) * Math.sin(h0))
  )
}

let climateGrid: Grid | null = null

/**
 * The coarse grid the energy balance runs on (642 cells, ~8° apart). The
 * model's own diffusion smooths out anything smaller than √(D/B) ≈ 32°, so
 * a finer grid would add nothing but cost (and stiffness).
 */
function getClimateGrid(): Grid {
  climateGrid ??= icosphere(3)
  return climateGrid
}

export function computeClimate(frame: Frame, grid: Grid, params: WorldParams): Climate {
  const d = derive(params)
  const cg = getClimateGrid()
  const n = cg.count
  const { xyz, offsets, neighbors } = cg

  // Each fine cell's place among the coarse cells (for blending back), and
  // each coarse cell's share of land.
  const blend = new Int32Array(3 * grid.count)
  const weights = new Float32Array(3 * grid.count)
  const land = new Float32Array(n)
  const cells = new Float32Array(n)
  let hint = -1
  for (let c = 0; c < grid.count; c++) {
    const x = grid.xyz[3 * c]
    const y = grid.xyz[3 * c + 1]
    const z = grid.xyz[3 * c + 2]
    hint = nearestCell(cg, x, y, z, hint)
    cells[hint]++
    if (frame.elevation[c] > 0) land[hint]++
    const b = locate(cg, x, y, z, hint)
    blend.set(b.cells, 3 * c)
    weights.set(b.weights, 3 * c)
  }
  for (let i = 0; i < n; i++) land[i] = cells[i] ? land[i] / cells[i] : 0

  const solar = (SOLAR_CONSTANT * d.star.luminosity) / params.distanceAu ** 2
  const tilt = (params.tiltDeg * Math.PI) / 180
  // A planet's greenhouse shifts its outgoing radiation (Earth's is 33 K).
  const olrA = OLR_A + OLR_B * (33 - GREENHOUSE_K[params.air])
  // Faster spin hinders heat transport towards the poles (D ∝ Ω⁻², Spiegel,
  // Menou & Scharf 2008); a locked planet turns once a year.
  const dayHours = d.tidallyLocked ? d.yearDays * 24 : params.dayHours
  // (Capped at 3×: transport can't keep growing as spin slows, and a locked
  // planet keeps a strong day–night contrast in climate models; tuned.)
  const diffusion = DIFFUSION * Math.min(3, Math.max(0.1, (dayHours / 24) ** 2))
  // The discrete Laplacian on the grid: (2 / 3h²) Σ (neighbour − cell).
  const k = (diffusion * 2) / (3 * cg.spacing ** 2)
  // Land and sea in a coarse cell keep their own temperatures (an 8° cell
  // averaged into one would let the ocean's ~20× heat capacity smother the
  // continents' seasons), exchanging heat as if across a cell's width.
  const exchange = k
  // Explicit steps stay stable while land's change per step is under its own
  // temperature; half a day or less.
  const yearSeconds = 365.25 * 86400
  const steps = Math.max(
    STEPS_PER_YEAR,
    Math.ceil((yearSeconds * (OLR_B + 7 * k + exchange)) / (0.8 * LAND_HEAT)),
  )
  const dt = yearSeconds / steps

  const lat = new Float32Array(n)
  const coalbedo = new Float32Array(n)
  // Distance from the point under the star, for a locked planet (star over 0°, 0°).
  const sub = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const z = xyz[3 * i + 2]
    lat[i] = Math.asin(Math.max(-1, Math.min(1, z)))
    coalbedo[i] = COALBEDO_A0 + (COALBEDO_A2 * (3 * z * z - 1)) / 2
    sub[i] = Math.max(0, xyz[3 * i])
  }

  let tLand = new Float32Array(n).fill(10)
  let tSea = new Float32Array(n).fill(10)
  let nextLand = new Float32Array(n)
  let nextSea = new Float32Array(n)
  const mean = new Float32Array(n)
  const monthlyLand = new Float32Array(12 * n)
  const monthlySea = new Float32Array(12 * n)
  for (let step = 0; step < steps * SPIN_UP_YEARS; step++) {
    const season = (2 * Math.PI * (step % steps)) / steps
    const dec = Math.asin(Math.sin(tilt) * Math.sin(season))
    for (let i = 0; i < n; i++) mean[i] = land[i] * tLand[i] + (1 - land[i]) * tSea[i]
    for (let i = 0; i < n; i++) {
      const sunlight = d.tidallyLocked ? solar * sub[i] : dailyInsolation(solar, lat[i], dec)
      let spread = 0
      for (let j = offsets[i]; j < offsets[i + 1]; j++) spread += mean[neighbors[j]] - mean[i]
      const transport = k * spread
      const gap = tSea[i] - tLand[i]
      const absorbedLand = sunlight * (tLand[i] < ICE_BELOW ? ICE_COALBEDO : coalbedo[i])
      const absorbedSea = sunlight * (tSea[i] < ICE_BELOW ? ICE_COALBEDO : coalbedo[i])
      nextLand[i] =
        tLand[i] +
        (dt / LAND_HEAT) *
          (absorbedLand - (olrA + OLR_B * tLand[i]) + transport + exchange * (1 - land[i]) * gap)
      nextSea[i] =
        tSea[i] +
        (dt / OCEAN_HEAT) *
          (absorbedSea - (olrA + OLR_B * tSea[i]) + transport - exchange * land[i] * gap)
    }
    ;[tLand, nextLand] = [nextLand, tLand]
    ;[tSea, nextSea] = [nextSea, tSea]
    if (step >= steps * (SPIN_UP_YEARS - 1)) {
      const month = Math.floor(((step % steps) * 12) / steps)
      // Step 0 is the March equinox (northern spring): that month is about
      // March, so shift by two to put January first.
      const m = (month + 2) % 12
      for (let i = 0; i < n; i++) {
        monthlyLand[m * n + i] += tLand[i] / (steps / 12)
        monthlySea[m * n + i] += tSea[i] / (steps / 12)
      }
    }
  }

  // Down to the fine grid: land cells from the land temperatures, sea cells
  // from the sea's, blended between coarse cells, and cooled with height.
  const fine = new Float32Array(12 * grid.count)
  const annual = new Float32Array(grid.count)
  const ice = new Uint8Array(grid.count)
  let meanT = 0
  for (let c = 0; c < grid.count; c++) {
    const onLand = frame.elevation[c] > 0
    const own = onLand ? monthlyLand : monthlySea
    const lapse = (LAPSE_RATE * Math.max(0, frame.elevation[c])) / 1000
    let warmest = -Infinity
    for (let m = 0; m < 12; m++) {
      let v = 0
      for (let q = 0; q < 3; q++) {
        const a = blend[3 * c + q]
        // A coarse cell with none of this surface lends its other one.
        const has = onLand ? land[a] > 0 : land[a] < 1
        v += weights[3 * c + q] * (has ? own : onLand ? monthlySea : monthlyLand)[m * n + a]
      }
      v -= lapse
      fine[m * grid.count + c] = v
      annual[c] += v / 12
      warmest = Math.max(warmest, v)
    }
    meanT += annual[c] / grid.count
    ice[c] = onLand ? (warmest < 0 ? 1 : 0) : annual[c] < SEA_FREEZES ? 1 : 0
  }

  // Nearer the star than the runaway greenhouse limit, the oceans boil away
  // (Kopparapu et al. 2014): no rain, no sea ice, and this model's
  // temperatures stop meaning much.
  const runaway = params.distanceAu < d.habitableZone[0]
  const { rain, windEast, windNorth } = precipitation(frame, grid, params, annual, ice, d)
  if (runaway) {
    rain.fill(0)
    ice.fill(0)
  }
  let meanRain = 0
  let iced = 0
  for (let c = 0; c < grid.count; c++) {
    meanRain += rain[c] / grid.count
    iced += ice[c]
  }
  return {
    monthly: fine,
    rain,
    ice,
    windEast,
    windNorth,
    meanTemperature: meanT,
    meanRain,
    regime: runaway ? 'runaway' : iced > 0.95 * grid.count ? 'snowball' : 'temperate',
  }
}

/**
 * Where the air rises (rain) and sinks (dry) in each hemisphere: at the
 * edges of the circulation cells, rising at the equator and every second
 * edge (Earth: rising at 0° and ~60°, sinking at ~30° and the poles).
 */
function ascent(latDeg: number, cellsPerHemisphere: number, tiltDeg: number): number {
  const width = 90 / cellsPerHemisphere
  const a = Math.abs(latDeg)
  let up = 0
  for (let edge = 0; edge <= cellsPerHemisphere; edge += 2) {
    const at = edge * width
    // The ITCZ wanders with the seasons, by about half the tilt.
    const spread = edge === 0 ? Math.hypot(8, tiltDeg / 2) : 10
    up += (edge === 0 ? 1 : 0.8) * Math.exp(-(((a - at) / spread) ** 2))
  }
  return 0.6 + 1.6 * up
}

/** The prevailing surface wind's direction (east, north) at a latitude. */
function prevailingWind(latDeg: number, cellsPerHemisphere: number): [number, number] {
  const width = 90 / cellsPerHemisphere
  const k = Math.min(cellsPerHemisphere - 1, Math.floor(Math.abs(latDeg) / width))
  const pole = Math.sign(latDeg) || 1
  // Cells with rising air on their equator side (k even: the Hadley cell)
  // blow towards the equator, turned west (easterlies, the trades); the next
  // blow polewards, turned east (westerlies).
  return k % 2 === 0 ? [-0.85, -0.5 * pole] : [0.85, 0.5 * pole]
}

function precipitation(
  frame: Frame,
  grid: Grid,
  params: WorldParams,
  annual: Float32Array,
  ice: Uint8Array,
  d: ReturnType<typeof derive>,
) {
  const { xyz, offsets, neighbors, count } = grid
  const windEast = new Float32Array(count)
  const windNorth = new Float32Array(count)
  // Wind as a 3D vector per cell, for finding who is downwind of whom.
  const wind = new Float32Array(3 * count)
  const rate = new Float32Array(count)
  const source = new Float32Array(count)
  for (let c = 0; c < count; c++) {
    const x = xyz[3 * c]
    const y = xyz[3 * c + 1]
    const z = xyz[3 * c + 2]
    const latDeg = (Math.asin(Math.max(-1, Math.min(1, z))) * 180) / Math.PI
    const lon = Math.atan2(y, x)
    const east = [-Math.sin(lon), Math.cos(lon), 0]
    const north = [-z * Math.cos(lon), -z * Math.sin(lon), Math.cos(Math.asin(z))]
    let we: number
    let wn: number
    let up: number
    if (d.tidallyLocked) {
      // Surface air flows towards the point under the star and rises there.
      const toward = [1 - x * x, -x * y, -x * z]
      const l = Math.hypot(toward[0], toward[1], toward[2]) || 1
      we = (toward[0] * east[0] + toward[1] * east[1]) / l
      wn = (toward[0] * north[0] + toward[1] * north[1] + toward[2] * north[2]) / l
      up = 0.6 + 1.6 * Math.max(0, x) ** 4
    } else {
      ;[we, wn] = prevailingWind(latDeg, d.circulationCells)
      up = ascent(latDeg, d.circulationCells, params.tiltDeg)
    }
    windEast[c] = we
    windNorth[c] = wn
    for (let i = 0; i < 3; i++) wind[3 * c + i] = we * east[i] + wn * north[i]
    rate[c] = RAIN_OUT * up
    // Open ocean evaporates, more where the air can hold more vapour.
    if (frame.elevation[c] <= 0 && !ice[c]) source[c] = saturationVapour(annual[c])
  }
  // Scale to the global total: Earth's ~1,200 mm a year, ~2% more per kelvin.
  let pattern = 0
  let sea = 0
  let seaTemperature = 0
  for (let c = 0; c < count; c++) {
    if (!source[c]) continue
    pattern += source[c]
    seaTemperature += annual[c]
    sea++
  }
  if (sea) {
    const total =
      OCEAN_EVAPORATION * Math.exp(EVAPORATION_PER_K * (seaTemperature / sea - EARTH_SEA_SURFACE))
    for (let c = 0; c < count; c++) source[c] *= (total * sea) / pattern
  }

  // Air forced up a slope rains more; air sinking down the lee side dries
  // out (the rain shadow).
  for (let c = 0; c < count; c++) {
    let rise = 0
    let weight = 0
    for (let k = offsets[c]; k < offsets[c + 1]; k++) {
      const n = neighbors[k]
      // How much the wind at the neighbour blows from it towards this cell.
      const toward =
        wind[3 * n] * (xyz[3 * c] - xyz[3 * n]) +
        wind[3 * n + 1] * (xyz[3 * c + 1] - xyz[3 * n + 1]) +
        wind[3 * n + 2] * (xyz[3 * c + 2] - xyz[3 * n + 2])
      if (toward <= 0) continue
      rise += toward * (Math.max(0, frame.elevation[c]) - Math.max(0, frame.elevation[n]))
      weight += toward
    }
    const slope = weight ? rise / weight : 0
    if (slope > 0) rate[c] += 0.25 * Math.min(1, slope / 1500)
    else rate[c] *= Math.max(0.4, 1 + slope / 2000)
    rate[c] = Math.min(0.9, rate[c])
  }

  // Each cell's share of its outgoing vapour per downwind neighbour.
  const share = new Float32Array(neighbors.length)
  for (let c = 0; c < count; c++) {
    let total = 0
    for (let k = offsets[c]; k < offsets[c + 1]; k++) {
      const n = neighbors[k]
      const toward =
        wind[3 * c] * (xyz[3 * n] - xyz[3 * c]) +
        wind[3 * c + 1] * (xyz[3 * n + 1] - xyz[3 * c + 1]) +
        wind[3 * c + 2] * (xyz[3 * n + 2] - xyz[3 * c + 2])
      share[k] = Math.max(0, toward)
      total += share[k]
    }
    // Some goes with the wind, some spreads to all sides (eddies).
    const m = offsets[c + 1] - offsets[c]
    for (let k = offsets[c]; k < offsets[c + 1]; k++) {
      share[k] = (1 - EDDY_SHARE) * (total ? share[k] / total : 1 / m) + EDDY_SHARE / m
    }
  }

  // Carry vapour downwind until it settles: each step, a cell rains out its
  // share of what arrives plus what it evaporates, and passes the rest on.
  const rain = new Float32Array(count)
  const vapour = new Float32Array(count)
  const incoming = new Float32Array(count)
  for (let iter = 0; iter < 120; iter++) {
    incoming.fill(0)
    for (let c = 0; c < count; c++) {
      const out = vapour[c]
      if (!out) continue
      for (let k = offsets[c]; k < offsets[c + 1]; k++) incoming[neighbors[k]] += out * share[k]
    }
    for (let c = 0; c < count; c++) {
      const sea = frame.elevation[c] <= 0
      const recycled = sea ? 0 : LAND_RECYCLING * rain[c]
      const total = incoming[c] + source[c] + recycled
      rain[c] = total * rate[c]
      vapour[c] = total - rain[c]
    }
  }
  return { rain, windEast, windNorth }
}
