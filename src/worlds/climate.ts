/**
 * A world's climate at one moment of its history: monthly temperatures and
 * rain for every cell, from standard simple models.
 *
 * Temperature: a seasonal moist energy-balance model on the sphere. Each
 * place gains sunlight (daily-mean insolation for its latitude and season),
 * loses heat to space as A + B·T, and reflects more where it is icy, with
 * the values North, Cahalan & Coakley (1981, Rev. Geophys. 19) fitted to
 * Earth; the air carries heat down the gradient of moist static energy
 * (heat plus the latent heat of its vapour), as in Hwang & Frierson (2010)
 * and Siler, Roe & Armour (2018), so warm, moist tropics share their heat
 * readily and stay evenly warm. Oceans store heat in a ~50 m mixed layer,
 * land barely at all, so continents swing between seasons and oceans don't.
 * Heights then cool by the standard lapse rate.
 *
 * Rain: the moist energy-balance model of Siler, Roe & Armour (2018, J.
 * Climate 31) sets how much rain each latitude gets. The air holds 80% of
 * the vapour it could at its temperature; storms (eddies) carry vapour
 * down its gradient, towards the poles; the Hadley cell's low-level trade
 * winds carry it towards the equator. Where these converge (the ITCZ, the
 * storm tracks) more rain falls than evaporates; where they diverge (the
 * subtropics), less. Their model assumes moist air everywhere, which holds
 * over the oceans but not inland, so on land the vapour is carried from
 * the coasts by the same storms, trades and the prevailing winds, raining
 * out on the way, as the land gives back to the air what its water balance
 * allows (Budyko's curve; see hydrology.ts). Air forced up a windward
 * slope cools until it is saturated and rains what it can no longer hold,
 * so the land beyond lies in a rain shadow.
 *
 * Seasons of rain: the year's rain is split between the months by how much
 * the same model rains at that latitude each month and how much vapour the
 * place's air can hold then. On Earth's map this puts the wettest month
 * within two of the real one over ~60% of the land. Moving the Hadley cell
 * with the season, or carrying the vapour inland month by month, matched
 * Earth's rain less well, so summer-dry (Mediterranean) and most monsoon
 * climates are missing.
 *
 * Life: plants draw water from the soil and give it back to the air, so
 * without them more of the rain runs off (hydrology.ts) and less falls again
 * further inland. In the global model of Kleidon, Fraedrich & Heimann (2000,
 * Climatic Change 44) a world as green as it could be has twice the rain on
 * land, and over three times the evaporation, of a desert one. On Earth's
 * map this model has 3.7 times the evaporation with life, but only a tenth
 * more rain: here the winds make up most of the loss with vapour from the
 * sea, so rivers carry twice as much without life, where theirs carry about
 * a third more. Temperatures are
 * kept the same either way: bare ground also reflects more sunlight, and
 * published models differ even on which way the whole effect goes (that one
 * has a desert world's land 1.2 K warmer, under fixed seas; Davin & de
 * Noblet-Ducoudré 2010, J. Climate 23, has clearing the forests cool the
 * globe by 1 K).
 */
import { borders, icosphere, locate, nearestCell, type Grid } from './grid'
import type { Frame } from './history'
import { evaporatedShare } from './hydrology'
import { derive, GREENHOUSE_K, type Derived, type WorldParams } from './params'

/** The Sun's output at 1 AU, W/m² (Kopp & Lean 2011). */
const SOLAR_CONSTANT = 1361
/**
 * Outgoing longwave radiation A + B·T (T in °C), W/m² and W/m²/K, and
 * co-albedos (1 − albedo), as fitted to Earth by North, Cahalan & Coakley
 * (1981).
 */
const OLR_A = 203.3
const OLR_B = 2.09
const COALBEDO_A0 = 0.681
const COALBEDO_A2 = -0.202
const ICE_COALBEDO = 0.38
/**
 * Seasonal snow on land: it lies where the land is below freezing and
 * absorbs 0.3 less of the sunlight than bare ground (planetary albedos of
 * 0.59 against 0.29: Oerlemans & van den Dool 1978, as used by Bowman 1982,
 * J. Geophys. Res. 87). North et al.'s co-albedos are a year's average, snow
 * and all, so the land absorbs more than they give while it is bare and
 * less while snow lies, keeping their average over its own year.
 */
const SNOW_BELOW = 0
const SNOW_CONTRAST = 0.3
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
 * Sea ice, as in Wagner & Eisenman (2015, J. Climate 28), after Maykut &
 * Untersteiner's (1971) column model: the sea holds one store of heat, the
 * mixed layer's warmth above freezing while open water and, once it
 * freezes, the latent heat its ice would need to melt (L_f per metre of
 * ice). Heat comes up through the ice from the water below by conduction,
 * k (T_freeze − T)/h, so its surface settles where that balances what it
 * loses: far colder than the water in winter, and at the melting point
 * while it melts in summer. Pure ice's conductivity and latent heat (2
 * W/m/K, 9.5 W yr m⁻³), as they use.
 */
const ICE_CONDUCTIVITY = 2
const ICE_LATENT_HEAT = 9.5 * 365.25 * 86400
const ICE_MELTS = 0
/** Ice 2 m thick where the starting state is frozen (Arctic pack ice is ~2–3 m; the years of seasons then set it). */
const STARTING_ICE_M = 2
/**
 * Open water absorbs 0.3 more of the sunlight than sea ice (co-albedos of
 * 0.7 − 0.1 sin² latitude against 0.4: North 1975, as used by Wagner &
 * Eisenman 2015). As with snow on land, the sea keeps North et al.'s
 * yearly average over its own year.
 */
const SEA_ICE_CONTRAST = 0.3
/**
 * Steps per year (half a day each, and a multiple of 12 so every month
 * averages as many; each cell's own terms are taken implicitly, so the steps
 * stay stable however fast heat spreads), sweeps towards the steady state of
 * the year's mean sunlight to start from, and years of seasons run from there
 * to settle into a repeating cycle (the ocean mixed layer takes ~3 years to
 * respond; after 6 the planet's mean is within ~0.15 K of a 60-year run).
 * Cells at an ice edge can take longer: without tilt, 3 worlds of 12 still had
 * up to 31 cells in 10,242 drifting by 1–4 K over the last year.
 */
const STEPS_PER_YEAR = 732
const STEADY_SWEEPS = 200
const SEASON_YEARS = 6
/**
 * Evaporation from Earth's oceans, ~1,200 mm a year on average (Trenberth et
 * al. 2007, J. Hydrometeorol. 8), with a mean sea surface near 18 °C. The
 * global total is limited by energy and rises only ~2% per kelvin of
 * warming (Held & Soden 2006, J. Climate 19). Where it happens follows the
 * energy reaching the surface, split between evaporation and heating the
 * air as over any wet surface (Priestley & Taylor 1972, Mon. Weather Rev.
 * 100): the warmer, the more goes into evaporation.
 */
const OCEAN_EVAPORATION = 1200
const EARTH_SEA_SURFACE = 18
const EVAPORATION_PER_K = 0.02
/** Specific heat of air, J/kg/K, and latent heat of vaporisation, J/kg. */
const AIR_HEAT = 1004
const LATENT_HEAT = 2.5e6
/**
 * The moist energy-balance model's constants (Siler, Roe & Armour 2018):
 * near-surface relative humidity, fixed at 80% (close to that over the
 * oceans, Peixoto & Oort 1996, J. Climate 9); the diffusivity of moist static energy,
 * m²/s, fitted to Earth's temperatures (ERA-Interim); the width, in sine
 * of latitude, of the Hadley cell's share of the transport (σx = 0.3,
 * Earth's cells reaching ~30°); and the upper troposphere's moist static
 * energy, 6% above the surface's at the equator.
 */
const RELATIVE_HUMIDITY = 0.8
const MOIST_DIFFUSIVITY = 1.16e6
const HADLEY_WIDTH = 0.3
const UPPER_ENERGY = 1.06
/** Surface pressure the model is set for, Pa. */
const SURFACE_PRESSURE = 1e5
/**
 * Prevailing low-level winds, m/s (Earth's trade winds and westerlies blow
 * at ~5–7 m/s near the surface; Peixoto & Oort 1992), and the share of the
 * moist static energy model's humidity measure, (p/g)·q, that the column
 * really holds: water vapour thins out with height over ~2 km, the air as
 * a whole over ~8 km.
 */
const WIND_SPEED = 5
const VAPOUR_SCALE_HEIGHT = 2000
const COLUMN_SHARE = VAPOUR_SCALE_HEIGHT / 8000
/**
 * How stable Earth's air is: its buoyancy frequency N, 1/s, from its lapse
 * rate, N² = (g/T)(g/cp − Γ), about 0.0105 at 288 K. Air is blocked, and goes
 * round a mountain rather than over it, once the mountain's height passes
 * about U/N (Fu, Rotunno & Xue 2019, J. Atmos. Sci. 76; Snyder et al. 1985,
 * J. Fluid Mech. 152, from the air's kinetic energy). This is dry air's N:
 * condensation weakens it, so in storms moist air climbs further (Minder &
 * Roe, “Orographic precipitation”).
 */
const EARTH_STABILITY = Math.sqrt((9.81 / 288) * (9.81 / AIR_HEAT - LAPSE_RATE / 1000))
/**
 * Winds around their mean, in equally likely classes, as multiples of it: the
 * Rayleigh distribution, often used for wind speeds (Corotis 1980, DOE/ET/20283-2;
 * Justus et al. 1978, J. Appl. Meteorol. 17, for the Weibull it is a case of).
 * Rain up a slope is the strong winds' doing: air at 80% humidity must rise
 * ~450 m before its vapour condenses, about as far as the mean wind can climb.
 */
const WIND_CLASSES = Array.from(
  { length: 12 },
  (_, i) => Math.sqrt(-2 * Math.log(1 - (i + 0.5) / 12)) / Math.sqrt(Math.PI / 2),
)
const YEAR_SECONDS = 365.25 * 86400
/** Latitude bands for the moist energy-balance model, equal in area. */
const BANDS = 48

export interface Climate {
  /** Temperature at each cell's own height, °C: 12 months × cells, January first. */
  monthly: Float32Array
  /** Yearly precipitation, mm. */
  rain: Float32Array
  /** The same month by month, mm: 12 months × cells, January first. */
  monthlyRain: Float32Array
  /**
   * What open water would evaporate here in a year, mm: at sea what it does
   * (unless frozen over), on land the potential evaporation that bounds how
   * much of the rain goes back to the air.
   */
  evaporation: Float32Array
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

/** Moist static energy per kg of air at 80% humidity, J/kg (temperature in °C), tabulated every 0.1 K. */
const TABLE_FROM = -150
const TABLE_STEP = 0.1
let energyTable: Float64Array | null = null

function getEnergyTable(): Float64Array {
  if (!energyTable) {
    energyTable = new Float64Array(2101) // −150 to 60 °C
    for (let i = 0; i < energyTable.length; i++) {
      const t = TABLE_FROM + i * TABLE_STEP
      energyTable[i] =
        AIR_HEAT * t +
        (LATENT_HEAT * 0.622 * RELATIVE_HUMIDITY * saturationVapour(t) * 100) / SURFACE_PRESSURE
    }
  }
  return energyTable
}

/** Moist static energy, J/kg, for a temperature in °C (beyond the table, extended in a straight line). */
function moistEnergy(celsius: number): number {
  const table = energyTable ?? getEnergyTable()
  const f = (celsius - TABLE_FROM) / TABLE_STEP
  const i = Math.min(table.length - 2, Math.max(0, Math.floor(f)))
  return table[i] + (table[i + 1] - table[i]) * (f - i)
}

/** How fast moist static energy rises with temperature, J/kg/K. */
function moistSlope(celsius: number): number {
  const table = energyTable ?? getEnergyTable()
  const i = Math.min(table.length - 2, Math.max(0, Math.floor((celsius - TABLE_FROM) / TABLE_STEP)))
  return (table[i + 1] - table[i]) / TABLE_STEP
}

let climateGrid: Grid | null = null

/**
 * The coarse grid the energy balance runs on (642 cells, ~8° apart). The
 * model's own diffusion smooths out anything smaller than √(D/B), ~25° in
 * cold, dry air and ~40° in warm, moist air, so a finer grid would add
 * nothing but cost.
 */
function getClimateGrid(): Grid {
  climateGrid ??= icosphere(3)
  return climateGrid
}

export function computeClimate(frame: Frame, grid: Grid, params: WorldParams): Climate {
  const d = derive(params)
  const cg = getClimateGrid()
  const edges = borders(cg)
  const n = cg.count
  const { xyz, offsets, neighbors } = cg

  // Each fine cell's place among the coarse cells (for blending back), and
  // each coarse cell's share of land.
  const blend = new Int32Array(3 * grid.count)
  const weights = new Float32Array(3 * grid.count)
  const home = new Int32Array(grid.count)
  const land = new Float32Array(n)
  const cells = new Float32Array(n)
  let hint = -1
  for (let c = 0; c < grid.count; c++) {
    const x = grid.xyz[3 * c]
    const y = grid.xyz[3 * c + 1]
    const z = grid.xyz[3 * c + 2]
    hint = nearestCell(cg, x, y, z, hint)
    home[c] = hint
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
  const spin = Math.min(3, Math.max(0.1, (dayHours / 24) ** 2))
  // Heat carried per unit difference in moist static energy (J/kg) between
  // neighbours, kg/m²/s: the air's mass (p/g) times the diffusivity, across
  // the border the cells share.
  const radius = d.radiusKm * 1000
  const carry = ((SURFACE_PRESSURE / d.gravity) * MOIST_DIFFUSIVITY * spin) / radius ** 2
  const links = edges.mixing.map((m) => carry * m)
  const linkSum = new Float64Array(n)
  for (let i = 0; i < n; i++) {
    for (let j = offsets[i]; j < offsets[i + 1]; j++) linkSum[i] += links[j]
  }
  // Land and sea in a coarse cell keep their own temperatures (an 8° cell
  // averaged into one would let the ocean's ~20× heat capacity smother the
  // continents' seasons), exchanging heat as if across a cell's width.
  // (2/3 over its square: what a regular hexagon passes each neighbour).
  const exchange = (carry * 2) / (3 * cg.spacing ** 2)
  const steps = STEPS_PER_YEAR
  const dt = YEAR_SECONDS / steps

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
  // The share of each month the sea is frozen over.
  const monthlyIce = new Float32Array(12 * n)
  // The sea's store of heat, J/m²: above freezing while open (≥ 0), the
  // latent heat of its ice once frozen (< 0).
  let seaHeat = new Float64Array(n)
  let nextHeat = new Float64Array(n)
  // Sunlight the sea absorbs each month of the last year, W/m², and what is
  // left of it once the sea has stored or given up heat (for evaporation).
  const absorbed = new Float32Array(12 * n)
  const released = new Float32Array(12 * n)
  const energy = new Float32Array(n)
  const slope = new Float32Array(n)
  // A year of daily sunlight, the same every year.
  const sunshine = new Float32Array(steps * n)
  for (let step = 0; step < steps; step++) {
    const dec = Math.asin(Math.sin(tilt) * Math.sin((2 * Math.PI * step) / steps))
    for (let i = 0; i < n; i++) {
      sunshine[step * n + i] = d.tidallyLocked
        ? solar * sub[i]
        : dailyInsolation(solar, lat[i], dec)
    }
  }
  // The share of each land's sunlight (outside the ice) that fell while
  // snow lay, over the last year, and its running sums for this one.
  const snowShare = new Float32Array(n)
  const snowSun = new Float64Array(n)
  const openSun = new Float64Array(n)
  // The same for sea ice at sea.
  const iceShare = new Float32Array(n)
  const iceSun = new Float64Array(n)
  const seaSun = new Float64Array(n)
  /** One step: land and sea gain sunlight, lose heat to space and share it (records into a month unless −1). */
  const advance = (sun: Float32Array, at: number, dt: number, month: number) => {
    for (let i = 0; i < n; i++) {
      mean[i] = land[i] * tLand[i] + (1 - land[i]) * tSea[i]
      energy[i] = moistEnergy(mean[i])
      slope[i] = moistSlope(mean[i])
    }
    for (let i = 0; i < n; i++) {
      const sunlight = sun[at + i]
      let transport = 0
      for (let j = offsets[i]; j < offsets[i + 1]; j++) {
        transport += links[j] * (energy[neighbors[j]] - energy[i])
      }
      const f = land[i]
      let landCoalbedo = ICE_COALBEDO
      if (tLand[i] >= ICE_BELOW) {
        const snow = tLand[i] < SNOW_BELOW
        openSun[i] += sunlight
        if (snow) snowSun[i] += sunlight
        landCoalbedo = Math.max(
          ICE_COALBEDO,
          Math.min(1, coalbedo[i] + SNOW_CONTRAST * (snowShare[i] - (snow ? 1 : 0))),
        )
      }
      const absorbedLand = sunlight * landCoalbedo
      const frozen = seaHeat[i] < 0
      let seaCoalbedo = ICE_COALBEDO
      if (tSea[i] >= ICE_BELOW) {
        seaSun[i] += sunlight
        if (frozen) iceSun[i] += sunlight
        seaCoalbedo = Math.max(
          ICE_COALBEDO,
          Math.min(1, coalbedo[i] + SEA_ICE_CONTRAST * (iceShare[i] - (frozen ? 1 : 0))),
        )
      }
      const absorbedSea = sunlight * seaCoalbedo
      if (month >= 0) absorbed[month * n + i] += (12 * absorbedSea) / steps
      // How fast each one's own heating falls as it warms, taken implicitly
      // so long steps stay stable.
      const linked = linkSum[i] * slope[i]
      let selfLand = OLR_B + f * linked
      let selfSea = OLR_B + (1 - f) * linked
      let gap = 0
      if (f > 0 && f < 1) {
        gap = exchange * (moistEnergy(tSea[i]) - moistEnergy(tLand[i]))
        selfLand += (1 - f) * exchange * moistSlope(tLand[i])
        selfSea += f * exchange * moistSlope(tSea[i])
      }
      nextLand[i] =
        tLand[i] +
        (dt * (absorbedLand - (olrA + OLR_B * tLand[i]) + transport + (1 - f) * gap)) /
          (LAND_HEAT + dt * selfLand)
      // The sea's heating at its present surface temperature (falling by
      // selfSea per kelvin as that warms).
      const heating = absorbedSea - (olrA + OLR_B * tSea[i]) + transport - f * gap
      if (!frozen) {
        // Open water warms or cools its mixed layer; below freezing, ice forms.
        const heat =
          (seaHeat[i] + dt * (heating + selfSea * (tSea[i] - SEA_FREEZES))) /
          (1 + (dt * selfSea) / OCEAN_HEAT)
        nextHeat[i] = heat
        nextSea[i] = SEA_FREEZES + Math.max(0, heat) / OCEAN_HEAT
      } else {
        // Ice: its top settles where the heat conducted up through it
        // balances the surface's losses (no warmer than melting), and the
        // surface's net gain melts it or its loss freezes more below.
        const conduct = (ICE_CONDUCTIVITY * ICE_LATENT_HEAT) / -seaHeat[i]
        const top = Math.min(
          ICE_MELTS,
          (conduct * SEA_FREEZES + heating + selfSea * tSea[i]) / (conduct + selfSea),
        )
        const heat = seaHeat[i] + dt * (heating - selfSea * (top - tSea[i]))
        nextHeat[i] = heat
        nextSea[i] = heat >= 0 ? SEA_FREEZES + heat / OCEAN_HEAT : top
      }
      if (month >= 0) {
        released[month * n + i] += (12 * (absorbedSea - (nextHeat[i] - seaHeat[i]) / dt)) / steps
      }
    }
    ;[tLand, nextLand] = [nextLand, tLand]
    ;[tSea, nextSea] = [nextSea, tSea]
    ;[seaHeat, nextHeat] = [nextHeat, seaHeat]
    if (month >= 0) {
      for (let i = 0; i < n; i++) {
        monthlyLand[month * n + i] += tLand[i] / (steps / 12)
        monthlySea[month * n + i] += tSea[i] / (steps / 12)
        if (seaHeat[i] < 0) monthlyIce[month * n + i] += 1 / (steps / 12)
      }
    }
  }

  // Start from the steady state under the year's mean sunlight, so a few
  // years of seasons settle it: one temperature per cell (land and sea
  // agree over a year), by Jacobi sweeps, rebalancing the planet's total
  // energy after each (transport only moves heat around).
  const yearly = new Float32Array(n)
  for (let i = 0; i < steps * n; i++) yearly[i % n] += sunshine[i] / steps
  const steady = tLand
  for (let sweep = 0; sweep < STEADY_SWEEPS; sweep++) {
    for (let i = 0; i < n; i++) {
      energy[i] = moistEnergy(steady[i])
      slope[i] = moistSlope(steady[i])
    }
    let imbalance = 0
    for (let i = 0; i < n; i++) {
      let transport = 0
      for (let j = offsets[i]; j < offsets[i + 1]; j++) {
        transport += links[j] * (energy[neighbors[j]] - energy[i])
      }
      const t = steady[i]
      const heating = yearly[i] * (t < ICE_BELOW ? ICE_COALBEDO : coalbedo[i]) - (olrA + OLR_B * t)
      imbalance += (heating * edges.area[i]) / (4 * Math.PI)
      nextLand[i] = t + (heating + transport) / (OLR_B + linkSum[i] * slope[i])
    }
    // Half the correction each sweep, so the ice's feedback can't overshoot it.
    for (let i = 0; i < n; i++) steady[i] = nextLand[i] + imbalance / OLR_B / 2
  }
  tSea.set(steady)
  for (let i = 0; i < n; i++) {
    seaHeat[i] =
      steady[i] >= SEA_FREEZES
        ? OCEAN_HEAT * (steady[i] - SEA_FREEZES)
        : -ICE_LATENT_HEAT * STARTING_ICE_M
    // Ice and snow there from the start are what the yearly averages expect
    // (counted as new, they would cost the first year's sunlight).
    iceShare[i] = seaHeat[i] < 0 ? 1 : 0
    snowShare[i] = steady[i] < SNOW_BELOW ? 1 : 0
  }
  for (let step = 0; step < steps * SEASON_YEARS; step++) {
    if (step % steps === 0 && step > 0) {
      for (let i = 0; i < n; i++) {
        snowShare[i] = openSun[i] ? snowSun[i] / openSun[i] : 0
        iceShare[i] = seaSun[i] ? iceSun[i] / seaSun[i] : 0
      }
      snowSun.fill(0)
      openSun.fill(0)
      iceSun.fill(0)
      seaSun.fill(0)
    }
    // Step 0 is the March equinox (northern spring): that month is about
    // March, so shift by two to put January first.
    const m = (Math.floor(((step % steps) * 12) / steps) + 2) % 12
    advance(sunshine, (step % steps) * n, dt, step >= steps * (SEASON_YEARS - 1) ? m : -1)
  }

  // Down to the fine grid: land cells from the land temperatures, sea cells
  // from the sea's, blended between coarse cells, and cooled with height.
  // A coarse cell's land temperature is that of its land on average; each
  // land cell moves from it towards the sea's as it gets more sea air than
  // the coarse cell's land does on average, or away from it with less, so
  // coasts the wind blows onto stay mild and interiors take the land's
  // extremes (keeping each coarse cell's mean).
  const winds = surfaceWinds(grid, d)
  const air = seaAir(frame, grid, d, spin, winds.vector)
  const airMean = new Float32Array(n)
  const landCells = new Float32Array(n)
  for (let c = 0; c < grid.count; c++) {
    if (frame.elevation[c] <= 0) continue
    airMean[home[c]] += air[c]
    landCells[home[c]]++
  }
  for (let i = 0; i < n; i++) if (landCells[i]) airMean[i] /= landCells[i]
  const fine = new Float32Array(12 * grid.count)
  const annual = new Float32Array(grid.count)
  const ice = new Uint8Array(grid.count)
  let meanT = 0
  for (let c = 0; c < grid.count; c++) {
    const onLand = frame.elevation[c] > 0
    const own = onLand ? monthlyLand : monthlySea
    const lapse = (LAPSE_RATE * Math.max(0, frame.elevation[c])) / 1000
    // How much more sea air this cell gets than the land around it, as a
    // share of the way from the land's temperature to the sea's.
    let shift = 0
    if (onLand) {
      let average = 0
      let weight = 0
      for (let q = 0; q < 3; q++) {
        const a = blend[3 * c + q]
        if (!landCells[a]) continue
        average += weights[3 * c + q] * airMean[a]
        weight += weights[3 * c + q]
      }
      average = weight ? average / weight : air[c]
      // (No further from the sea's than as far again as the coarse cell's
      // land is: the coarse model doesn't say how cold land with no sea air
      // at all gets, so a cell of mostly coast doesn't stretch its few
      // inland cells beyond that.)
      if (average < 0.999) shift = Math.max(-1, (air[c] - average) / (1 - average))
    }
    let warmest = -Infinity
    for (let m = 0; m < 12; m++) {
      let v = 0
      let sea = 0
      for (let q = 0; q < 3; q++) {
        const a = blend[3 * c + q]
        const w = weights[3 * c + q]
        // A coarse cell with none of this surface lends its other one.
        const has = onLand ? land[a] > 0 : land[a] < 1
        v += w * (has ? own : onLand ? monthlySea : monthlyLand)[m * n + a]
        sea += w * (land[a] < 1 ? monthlySea : monthlyLand)[m * n + a]
      }
      v += shift * (sea - v) - lapse
      fine[m * grid.count + c] = v
      annual[c] += v / 12
      warmest = Math.max(warmest, v)
    }
    meanT += annual[c] / grid.count
    if (onLand) ice[c] = warmest < 0 ? 1 : 0
    else {
      // Sea ice all year: frozen over most of every month, by the coarse
      // cells around that have sea.
      let least = Infinity
      for (let m = 0; m < 12; m++) {
        let frozen = 0
        let total = 0
        for (let q = 0; q < 3; q++) {
          const a = blend[3 * c + q]
          if (land[a] >= 1) continue
          frozen += weights[3 * c + q] * monthlyIce[m * n + a]
          total += weights[3 * c + q]
        }
        least = Math.min(least, total ? frozen / total : annual[c] < SEA_FREEZES ? 1 : 0)
      }
      ice[c] = least > 0.5 ? 1 : 0
    }
  }

  // Nearer the star than the runaway greenhouse limit, the oceans boil away
  // (Kopparapu et al. 2014): no rain, no sea ice, and this model's
  // temperatures stop meaning much.
  const runaway = params.distanceAu < d.habitableZone[0]
  const moist = moistBands(
    cg,
    land,
    monthlyLand,
    monthlySea,
    absorbed,
    released,
    frame,
    grid,
    annual,
    ice,
    d,
    spin,
  )
  // What open water would evaporate at each cell, month by month at its own
  // temperature (sea ice: next to nothing).
  const evaporation = new Float32Array(grid.count)
  for (let c = 0; c < grid.count; c++) {
    if (ice[c] && frame.elevation[c] <= 0) continue
    const [b0, f] = bandOf(axisOf(d.tidallyLocked, grid.xyz[3 * c], grid.xyz[3 * c + 2]))
    let sum = 0
    for (let m = 0; m < 12; m++) {
      const at = m * BANDS + b0
      // Land barely stores heat, so its evaporation follows the sunlight.
      const from = frame.elevation[c] > 0 ? moist.sun : moist.heat
      const heat = from[at] + f * (from[at + 1] - from[at])
      sum += evaporativeShare(fine[m * grid.count + c]) * heat
    }
    evaporation[c] = (moist.evaporationScale * sum * YEAR_SECONDS) / 12
  }
  const { rain, monthlyRain } = precipitation(
    frame,
    grid,
    fine,
    evaporation,
    d,
    moist,
    spin,
    winds,
    params.life,
  )
  if (runaway) {
    rain.fill(0)
    monthlyRain.fill(0)
    evaporation.fill(0)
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
    monthlyRain,
    evaporation,
    ice,
    windEast: winds.east,
    windNorth: winds.north,
    meanTemperature: meanT,
    meanRain,
    regime: runaway ? 'runaway' : iced > 0.95 * grid.count ? 'snowball' : 'temperate',
  }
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

/** How fast a field of 3D vectors flows along each link, from its cell to its neighbour, halfway between them. */
function alongLinks(grid: Grid, field: Float32Array): Float32Array {
  const { count, xyz, offsets, neighbors } = grid
  const along = new Float32Array(neighbors.length)
  for (let c = 0; c < count; c++) {
    for (let k = offsets[c]; k < offsets[c + 1]; k++) {
      const n = neighbors[k]
      let sum = 0
      let square = 0
      for (let i = 0; i < 3; i++) {
        const e = xyz[3 * n + i] - xyz[3 * c + i]
        sum += (e * (field[3 * c + i] + field[3 * n + i])) / 2
        square += e * e
      }
      along[k] = sum / Math.sqrt(square)
    }
  }
  return along
}

interface Winds {
  east: Float32Array
  north: Float32Array
  vector: Float32Array
}

/**
 * The prevailing surface wind at each cell: its east and north components
 * and the same as a 3D unit vector. The belts' winds (trades, westerlies,
 * polar easterlies), or on a locked planet air flowing in towards the
 * point under the star, where it rises.
 */
function surfaceWinds(grid: Grid, d: Derived): Winds {
  const { xyz, count } = grid
  const east = new Float32Array(count)
  const north = new Float32Array(count)
  const vector = new Float32Array(3 * count)
  for (let c = 0; c < count; c++) {
    const x = xyz[3 * c]
    const y = xyz[3 * c + 1]
    const z = xyz[3 * c + 2]
    const lon = Math.atan2(y, x)
    const toEast = [-Math.sin(lon), Math.cos(lon), 0]
    const toNorth = [-z * Math.cos(lon), -z * Math.sin(lon), Math.sqrt(Math.max(0, 1 - z * z))]
    let we: number
    let wn: number
    if (d.tidallyLocked) {
      const across = Math.max(0.05, Math.sqrt(1 - x * x))
      const up = [(1 - x * x) / across, (-x * y) / across, (-x * z) / across]
      we = up[0] * toEast[0] + up[1] * toEast[1]
      wn = up[0] * toNorth[0] + up[1] * toNorth[1] + up[2] * toNorth[2]
      const l = Math.hypot(we, wn) || 1
      we /= l
      wn /= l
    } else {
      const latDeg = (Math.asin(Math.max(-1, Math.min(1, z))) * 180) / Math.PI
      ;[we, wn] = prevailingWind(latDeg, d.circulationCells)
    }
    east[c] = we
    north[c] = wn
    for (let i = 0; i < 3; i++) vector[3 * c + i] = we * toEast[i] + wn * toNorth[i]
  }
  return { east, north, vector }
}

/**
 * How long air from the sea takes to take on the land's temperature, s:
 * about a day, the time a ~1 km boundary layer (~1.2 MJ/m²/K) needs to
 * reach the ground's temperature through ~15 W/m²/K of turbulent and
 * radiative exchange (Garratt 1992, The Atmospheric Boundary Layer;
 * Stull 1988). At Earth's 5 m/s that is ~400 km of wind.
 */
const SEA_AIR_SECONDS = 86400

/**
 * How much of each cell's air is still sea air, 0–1 (1 at sea): carried
 * inland by the prevailing wind and the eddies, and taking on the land's
 * temperature as it goes. So a coast the westerlies blow onto keeps a mild
 * sea climate far inland (as western Europe does), and one they blow off
 * gets the continent's (Labrador, the Sea of Okhotsk): the main reason
 * Earth's zones are so far from its circles of latitude (Seager et al.
 * 2002, Q. J. R. Meteorol. Soc. 128).
 */
function seaAir(
  frame: Frame,
  grid: Grid,
  d: Derived,
  spin: number,
  wind: Float32Array,
): Float32Array {
  const { offsets, neighbors, count } = grid
  const edges = borders(grid)
  const radius = d.radiusKm * 1000
  const toDiffuse = (MOIST_DIFFUSIVITY * spin) / radius ** 2
  const along = alongLinks(grid, wind)
  // What comes in from each neighbour per unit of its sea air, 1/s, and what goes out.
  const into = new Float32Array(neighbors.length)
  const outSum = new Float32Array(count)
  for (let c = 0; c < count; c++) {
    for (let k = offsets[c]; k < offsets[c + 1]; k++) {
      const mixed = toDiffuse * edges.mixing[k]
      const toDrift = (WIND_SPEED / radius) * edges.flow[k]
      into[k] = mixed + toDrift * Math.max(0, -along[k])
      outSum[c] += mixed + toDrift * Math.max(0, along[k])
    }
  }
  // Steady state inland (inflow = outflow + what turns into land air), by
  // over-relaxed Gauss–Seidel sweeps.
  const share = new Float32Array(count)
  const inland: number[] = []
  for (let c = 0; c < count; c++) {
    if (frame.elevation[c] > 0) inland.push(c)
    else share[c] = 1
  }
  const decay = 1 / SEA_AIR_SECONDS
  for (let sweep = 0; sweep < 500; sweep++) {
    let change = 0
    for (const c of inland) {
      let inflow = 0
      for (let k = offsets[c]; k < offsets[c + 1]; k++) inflow += into[k] * share[neighbors[k]]
      const next = Math.min(
        1,
        Math.max(0, share[c] + 1.4 * (inflow / (outSum[c] + decay) - share[c])),
      )
      change = Math.max(change, Math.abs(next - share[c]))
      share[c] = next
    }
    if (change < 1e-4) break
  }
  return share
}

/** The air's vapour as the moist energy-balance model counts it, (p/g)·q, kg/m², at 80% humidity. */
function vapourMass(celsius: number, gravity: number): number {
  return (0.622 * RELATIVE_HUMIDITY * saturationVapour(celsius) * 100) / gravity
}

/**
 * The share of a wet surface's energy that goes into evaporation, ε/(1+ε)
 * where ε is L/cₚ times the rate saturation humidity rises with temperature
 * (Priestley & Taylor 1972): ~0.75 at 25 °C, ~0.4 at 0 °C.
 */
function evaporativeShare(celsius: number): number {
  const slope = (17.67 * 243.5) / (celsius + 243.5) ** 2 // how fast ln(saturation vapour) rises, per K (Bolton 1980)
  const e =
    (LATENT_HEAT / AIR_HEAT) *
    ((0.622 * saturationVapour(celsius) * 100) / SURFACE_PRESSURE) *
    slope
  return e / (1 + e)
}

interface MoistBands {
  /** Rain per unit of the air's vapour, P / ((p/g)·q), at each band's centre, 1/s. */
  rainRate: Float64Array
  /** The same for each month (12 × bands), January first. */
  monthlyRate: Float64Array
  /** Open water's evaporation, kg/m²/s, is this times its evaporative share (`evaporativeShare`) and the month's `heat`. */
  evaporationScale: number
  /** Sunlight absorbed at the surface by month and band (12 × BANDS), W/m². */
  sun: Float64Array
  /**
   * The same less what the sea stores in summer, plus what it gives up in
   * winter (12 × BANDS), W/m²: what open water has to evaporate with. The sea
   * evaporates most in autumn and winter, long after its sunniest month.
   */
  heat: Float64Array
  /** The Hadley cell's low-level mass transport towards lower x at each band edge, kg/s. */
  hadley: Float64Array
  /** How far from the equator the Hadley cell carries the transport, in x (Infinity: everywhere). */
  width: number
}

/**
 * The circulation's axis: the spin axis, or on a locked planet the line to
 * its star, round which the air overturns (rising under the star).
 */
const axisOf = (locked: boolean, x: number, z: number) => (locked ? x : z)

/** The band below x (by its centre) and how far towards the next one x lies, for interpolating. */
function bandOf(x: number): [number, number] {
  const f = Math.min(BANDS - 1, Math.max(0, (x + 1) / (2 / BANDS) - 0.5))
  const b0 = Math.min(BANDS - 2, Math.floor(f))
  return [b0, f - b0]
}

/** Legendre polynomials P₀…P₆ at x (smooth profiles along the circulation's axis). */
const DEGREE = 6
function legendre(x: number, out: Float64Array): Float64Array {
  out[0] = 1
  out[1] = x
  for (let n = 1; n < DEGREE; n++)
    out[n + 1] = ((2 * n + 1) * x * out[n] - n * out[n - 1]) / (n + 1)
  return out
}

/**
 * Least-squares fits of fields on the coarse grid to Legendre polynomials
 * in x, as energy-balance models describe their zonal means (North et al.
 * 1981): smooth, where averaging ~640 cells into bands would be noisy.
 */
function legendreFitter(xs: Float64Array) {
  const terms = DEGREE + 1
  const basis = new Float64Array(xs.length * terms)
  const row = new Float64Array(terms)
  const normal = new Float64Array(terms * terms)
  for (let i = 0; i < xs.length; i++) {
    legendre(xs[i], row)
    basis.set(row, i * terms)
    for (let r = 0; r < terms; r++)
      for (let c = 0; c < terms; c++) normal[r * terms + c] += row[r] * row[c]
  }
  return (field: (i: number) => number): Float64Array => {
    // Solve the normal equations by Gaussian elimination (7 × 7).
    const m = Float64Array.from(normal)
    const v = new Float64Array(terms)
    for (let i = 0; i < xs.length; i++) {
      const f = field(i)
      for (let r = 0; r < terms; r++) v[r] += basis[i * terms + r] * f
    }
    for (let col = 0; col < terms; col++) {
      for (let r = col + 1; r < terms; r++) {
        const factor = m[r * terms + col] / m[col * terms + col]
        for (let c = col; c < terms; c++) m[r * terms + c] -= factor * m[col * terms + c]
        v[r] -= factor * v[col]
      }
    }
    for (let r = terms - 1; r >= 0; r--) {
      let sum = v[r]
      for (let c = r + 1; c < terms; c++) sum -= m[r * terms + c] * v[c]
      v[r] = sum / m[r * terms + r]
    }
    return v
  }
}

function evaluate(coefficients: Float64Array, x: number, scratch: Float64Array): number {
  legendre(x, scratch)
  let sum = 0
  for (let n = 0; n <= DEGREE; n++) sum += coefficients[n] * scratch[n]
  return sum
}

/**
 * The moist energy-balance model of Siler, Roe & Armour (2018) in bands of
 * x (sine of latitude, or of the star's height on a locked planet), month
 * by month so the rain belts follow the seasons: the vapour each band's air
 * carries to its neighbours, by eddies down the gradient and in the Hadley
 * cell's low-level branch towards the equator, and from that how much rain
 * falls in each band beyond what evaporates.
 */
function moistBands(
  cg: Grid,
  land: Float32Array,
  monthlyLand: Float32Array,
  monthlySea: Float32Array,
  absorbed: Float32Array,
  released: Float32Array,
  frame: Frame,
  grid: Grid,
  annual: Float32Array,
  ice: Uint8Array,
  d: ReturnType<typeof derive>,
  spin: number,
): MoistBands {
  const locked = d.tidallyLocked
  const g = d.gravity
  const a = d.radiusKm * 1000
  const n = cg.count
  const dx = 2 / BANDS
  const scratch = new Float64Array(DEGREE + 1)

  // Smooth monthly profiles of temperature (land and sea blended) and of
  // the sunlight the sea absorbs.
  const xs = new Float64Array(n)
  for (let i = 0; i < n; i++) xs[i] = axisOf(locked, cg.xyz[3 * i], cg.xyz[3 * i + 2])
  const fit = legendreFitter(xs)
  const t = new Float64Array(12 * BANDS)
  const sun = new Float64Array(12 * BANDS)
  const heat = new Float64Array(12 * BANDS)
  for (let m = 0; m < 12; m++) {
    const tc = fit((i) => land[i] * monthlyLand[m * n + i] + (1 - land[i]) * monthlySea[m * n + i])
    const sc = fit((i) => absorbed[m * n + i])
    const hc = fit((i) => released[m * n + i])
    for (let b = 0; b < BANDS; b++) {
      const x = -1 + (b + 0.5) * dx
      t[m * BANDS + b] = evaluate(tc, x, scratch)
      sun[m * BANDS + b] = Math.max(0, evaluate(sc, x, scratch))
      heat[m * BANDS + b] = Math.max(0, evaluate(hc, x, scratch))
    }
  }

  // Each band's share of sea, and of its sea that is open water.
  const sea = new Float64Array(BANDS)
  const open = new Float64Array(BANDS)
  const cells = new Float64Array(BANDS)
  let seaTemperature = 0
  let seaCells = 0
  for (let c = 0; c < grid.count; c++) {
    const x = axisOf(locked, grid.xyz[3 * c], grid.xyz[3 * c + 2])
    const b = Math.min(BANDS - 1, Math.floor((x + 1) / dx))
    cells[b]++
    if (frame.elevation[c] > 0) continue
    sea[b]++
    if (ice[c]) continue
    open[b]++
    seaTemperature += annual[c]
    seaCells++
  }
  const mean = new Float64Array(BANDS)
  for (let b = 0; b < BANDS; b++) {
    for (let m = 0; m < 12; m++) mean[b] += t[m * BANDS + b] / 12
    // A band with no sea: open water if its sea would be warm enough.
    open[b] = sea[b] ? open[b] / sea[b] : mean[b] >= SEA_FREEZES ? 1 : 0
    sea[b] /= cells[b]
  }

  // Evaporation from open water, scaled to Earth's total for the world's
  // sea temperature (~2% more per kelvin).
  const pattern = new Float64Array(12 * BANDS)
  let wet = 0
  let weighted = 0
  for (let b = 0; b < BANDS; b++) {
    for (let m = 0; m < 12; m++) {
      const k = m * BANDS + b
      pattern[k] = evaporativeShare(t[k]) * heat[k]
      weighted += (sea[b] * open[b] * pattern[k]) / 12
    }
    wet += sea[b] * open[b]
  }
  const target = seaCells
    ? OCEAN_EVAPORATION *
      Math.exp(EVAPORATION_PER_K * (seaTemperature / seaCells - EARTH_SEA_SURFACE))
    : 0
  const scale = weighted ? (target * wet) / weighted / YEAR_SECONDS : 0

  // The Hadley cell reaches as far as the planet's first circulation cell
  // (Earth's three cells per hemisphere: σx = 0.3). On a locked planet the
  // day–night overturning carries it all, as in idealised models of such
  // planets (Merlis & Schneider 2010).
  const width = locked
    ? Infinity
    : (HADLEY_WIDTH * Math.sin(Math.PI / (2 * d.circulationCells))) / Math.sin(Math.PI / 6)
  const diffusivity = MOIST_DIFFUSIVITY * spin
  const vapour = new Float64Array(BANDS)
  const q = new Float64Array(BANDS)
  const h = new Float64Array(BANDS)
  const flux = new Float64Array(BANDS + 1) // vapour carried towards higher x, kg/s
  const hadley = new Float64Array(BANDS + 1)
  const rain = new Float64Array(BANDS)
  const monthlyRate = new Float64Array(12 * BANDS)
  const held = new Float64Array(BANDS) // the year's mean vapour
  for (let m = 0; m < 12; m++) {
    let hMax = -Infinity
    for (let b = 0; b < BANDS; b++) {
      vapour[b] = vapourMass(t[m * BANDS + b], g)
      held[b] += vapour[b] / 12
      q[b] = (vapour[b] * g) / SURFACE_PRESSURE
      h[b] = AIR_HEAT * (t[m * BANDS + b] + 273.15) + LATENT_HEAT * q[b]
      hMax = Math.max(hMax, h[b])
    }
    const top = UPPER_ENERGY * hMax
    for (let e = 1; e < BANDS; e++) {
      const x = -1 + e * dx
      const geometry = 2 * Math.PI * diffusivity * (1 - x * x)
      // Total moist static energy transport (W), the Hadley cell's share of
      // it, and the mass its low-level branch carries back the other way.
      const total = (-(SURFACE_PRESSURE / g) * geometry * (h[e] - h[e - 1])) / dx
      const w = locked ? 1 : Math.exp(-((x / width) ** 2))
      const stability = top - (h[e] + h[e - 1]) / 2
      const psi = stability > 0 ? (w * total) / stability : 0
      hadley[e] += psi / 12
      flux[e] =
        (-geometry * (1 - w) * (vapour[e] - vapour[e - 1])) / dx - (psi * (q[e] + q[e - 1])) / 2
    }
    for (let b = 0; b < BANDS; b++) {
      const evaporation = open[b] * scale * pattern[m * BANDS + b]
      const converging = -(flux[b + 1] - flux[b]) / (2 * Math.PI * a * a * dx)
      const falling = Math.max(0, evaporation + converging)
      rain[b] += falling / 12
      monthlyRate[m * BANDS + b] = falling / vapour[b]
    }
  }
  const rainRate = new Float64Array(BANDS)
  for (let b = 0; b < BANDS; b++) rainRate[b] = rain[b] / held[b]
  return { rainRate, monthlyRate, evaporationScale: scale, sun, heat, hadley, width }
}

/**
 * Rain on the fine grid. At sea the air holds 80% of what it could, and
 * rains at its band's rate (warmer seas, holding more, rain more). Inland,
 * the vapour comes from the coasts, carried by eddies, the Hadley cell and
 * the prevailing winds, raining out on the way (and partly evaporating
 * again, by Budyko's curve); air the wind lifts up a slope rains what it can no longer hold,
 * leaving drier air for the land beyond.
 */
function precipitation(
  frame: Frame,
  grid: Grid,
  monthly: Float32Array,
  evaporation: Float32Array,
  d: ReturnType<typeof derive>,
  moist: MoistBands,
  spin: number,
  winds: Winds,
  life: boolean,
): { rain: Float32Array; monthlyRain: Float32Array } {
  const { xyz, offsets, neighbors, count } = grid
  const edges = borders(grid)
  const locked = d.tidallyLocked
  const g = d.gravity
  const a = d.radiusKm * 1000
  const dx = 2 / BANDS
  // The vapour's drift (m/s, 3D).
  const drift = new Float32Array(3 * count)
  const rate = new Float32Array(count)
  const eddy = new Float32Array(count)
  for (let c = 0; c < count; c++) {
    const x = xyz[3 * c]
    const y = xyz[3 * c + 1]
    const z = xyz[3 * c + 2]
    const lon = Math.atan2(y, x)
    const east = [-Math.sin(lon), Math.cos(lon), 0]
    const s = axisOf(locked, x, z)
    // The band's rain rate and the Hadley transport here, interpolated.
    const [b0, f] = bandOf(s)
    rate[c] = moist.rainRate[b0] + f * (moist.rainRate[b0 + 1] - moist.rainRate[b0])
    const fe = Math.min(BANDS, (s + 1) / dx)
    const e0 = Math.min(BANDS - 1, Math.floor(fe))
    const psi = moist.hadley[e0] + (fe - e0) * (moist.hadley[e0 + 1] - moist.hadley[e0])
    eddy[c] = locked ? 0 : 1 - Math.exp(-((s / moist.width) ** 2))
    // Towards higher x along the surface, and the Hadley drift that way.
    const across = Math.max(0.05, Math.sqrt(1 - s * s))
    const axis = locked ? [1, 0, 0] : [0, 0, 1]
    const up = [0, 1, 2].map((i) => (axis[i] - s * xyz[3 * c + i]) / across)
    const hadleyDrift = (-psi * g) / (2 * Math.PI * a * across * SURFACE_PRESSURE)
    // The trades and westerlies carry the column's vapour with them (on a
    // locked planet, the inflow towards the star is the Hadley drift).
    const zonal = locked ? 0 : Math.sign(winds.east[c]) * WIND_SPEED * COLUMN_SHARE
    for (let i = 0; i < 3; i++) drift[3 * c + i] = zonal * east[i] + hadleyDrift * up[i]
  }

  // What the air at each cell could hold, saturated, at the temperature it
  // would have at sea level (the air over high ground forms its own layer),
  // averaged over the months: warm air holds so much more that a continent's
  // summer counts for far more than its winter, and at the year's average
  // temperature its air would seem full.
  const capacity = new Float32Array(count)
  const monthlyCapacity = new Float32Array(12 * count)
  for (let c = 0; c < count; c++) {
    const below = (LAPSE_RATE * Math.max(0, frame.elevation[c])) / 1000
    for (let m = 0; m < 12; m++) {
      const holds = vapourMass(monthly[m * count + c] + below, g) / RELATIVE_HUMIDITY
      monthlyCapacity[m * count + c] = holds
      capacity[c] += holds / 12
    }
  }

  // What comes to each cell from each neighbour per unit of the neighbour's
  // vapour, 1/s, and what goes out per unit of its own: eddy diffusion, and
  // the drift downwind (finite volumes over the cells' borders, upwind).
  const into = new Float32Array(neighbors.length)
  const carried = new Float32Array(neighbors.length) // the drift's part
  // For each link up a slope, where its classes of wind start in `kept`, the
  // share of vapour each leaves in the air it lifts.
  const lift = new Int32Array(neighbors.length).fill(-1)
  const kept: number[] = []
  const outSum = new Float32Array(count)
  const toDiffuse = (MOIST_DIFFUSIVITY * spin) / a ** 2
  const along = alongLinks(grid, drift)
  // How far the wind climbs before the air goes round: less where gravity is
  // stronger, taking the air's lapse rate, and so N, to grow in step with it.
  const climb = WIND_SPEED / ((EARTH_STABILITY * g) / 9.81)
  const windSum = WIND_CLASSES.reduce((sum, w) => sum + w, 0)
  for (let c = 0; c < count; c++) {
    for (let k = offsets[c]; k < offsets[c + 1]; k++) {
      const n = neighbors[k]
      carried[k] = (edges.flow[k] / a) * Math.max(0, -along[k])
      // Wind blowing up a slope by Δz lifts the air in its lowest Δz, which
      // holds 1 − e^(−Δz/H) of the column's vapour (H: vapour's ~2 km scale
      // height), and cools it until it holds e^(−Δz/H) as much, up to the
      // height it can climb.
      const rise = Math.max(0, frame.elevation[c]) - Math.max(0, frame.elevation[n])
      if (rise > 0 && carried[k] > 0) {
        lift[k] = kept.length
        for (const w of WIND_CLASSES) {
          kept.push(Math.exp(-Math.min(w * climb, rise) / VAPOUR_SCALE_HEIGHT))
        }
      }
      const mixed = (toDiffuse * edges.mixing[k] * (eddy[c] + eddy[n])) / 2
      into[k] = mixed + carried[k]
      outSum[c] += mixed + (edges.flow[k] / a) * Math.max(0, along[k])
    }
  }

  // The sea holds its vapour fixed; inland, solve for the steady state
  // (inflow = outflow + rain not evaporated again) by over-relaxed
  // Gauss–Seidel sweeps.
  const vapour = new Float32Array(count)
  const inland: number[] = []
  for (let c = 0; c < count; c++) {
    vapour[c] = RELATIVE_HUMIDITY * capacity[c]
    if (frame.elevation[c] > 0) inland.push(c)
  }
  const inflowTo = (c: number) => {
    let sum = 0
    for (let k = offsets[c]; k < offsets[c + 1]; k++) sum += into[k] * vapour[neighbors[k]]
    return sum
  }
  /** Rain from air the wind lifts up the slope to here, beyond what it can then hold. */
  const slopeRain = (c: number) => {
    let sum = 0
    for (let k = offsets[c]; k < offsets[c + 1]; k++) {
      if (lift[k] < 0) continue
      const n = neighbors[k]
      for (let w = 0; w < WIND_CLASSES.length; w++) {
        const e = kept[lift[k] + w]
        // Stronger winds carry more of the vapour.
        const share = WIND_CLASSES[w] / windSum
        sum += share * carried[k] * (1 - e) * Math.max(0, vapour[n] - e * capacity[n])
      }
    }
    return sum
  }
  // Rain falls from the vapour above the ground, a share e^(−z/H) of the
  // column over high ground (H: vapour's ~2 km scale height); what is
  // carried stays the air's moisture content, which the eddies mix. Air the
  // wind brings down a lee slope by Δz warms until it could hold e^(Δz/H) as
  // much, so its relative humidity, and rain, falls by e^(−Δz/H) (the föhn
  // on the lee side of a range).
  const above = new Float32Array(count)
  for (const c of inland) {
    let drop = 0
    let weight = 0
    for (let k = offsets[c]; k < offsets[c + 1]; k++) {
      drop += carried[k] * Math.max(0, frame.elevation[neighbors[k]] - frame.elevation[c])
      weight += carried[k]
    }
    const descent = weight ? drop / weight : 0
    above[c] = Math.exp(-(frame.elevation[c] + descent) / VAPOUR_SCALE_HEIGHT)
  }
  // (Over-relaxing more makes cells the wind dominates overshoot.)
  const relax = 1.4
  // The share of the rain that runs off rather than evaporating again
  // (Budyko's curve), updated every few sweeps as the rain settles.
  const lost = new Float32Array(count)
  for (let sweep = 0; sweep < 500; sweep++) {
    let change = 0
    for (const c of inland) {
      const lifted = slopeRain(c)
      if (sweep % 4 === 0) {
        const rainHere = (above[c] * rate[c] * vapour[c] + lifted) * YEAR_SECONDS
        lost[c] = 1 - evaporatedShare(evaporation[c], rainHere, life)
      }
      // Air nothing carries away and that never rains (still air on a locked
      // planet's night side) has no steady state: its vapour reaches no other
      // cell and none of it falls, so it is left as it is (dividing by zero
      // would spread NaN to its neighbours through inflowTo).
      const sink = outSum[c] + lost[c] * above[c] * rate[c]
      if (!(sink > 0)) continue
      const steady = (inflowTo(c) - lost[c] * lifted) / sink
      const next = Math.max(0, vapour[c] + relax * (steady - vapour[c]))
      change = Math.max(change, Math.abs(next - vapour[c]) / (next + 0.01))
      vapour[c] = next
    }
    if (change < 1e-4) break
  }

  const rain = new Float32Array(count)
  const monthlyRain = new Float32Array(12 * count)
  const shares = new Float64Array(12)
  for (let c = 0; c < count; c++) {
    const onLand = frame.elevation[c] > 0
    const falling = (onLand ? above[c] : 1) * rate[c] * vapour[c] * YEAR_SECONDS // kg/m² = mm
    const lifted = onLand ? slopeRain(c) * YEAR_SECONDS : 0
    rain[c] = falling + lifted
    const [b0, f] = bandOf(axisOf(locked, xyz[3 * c], xyz[3 * c + 2]))
    let sum = 0
    for (let m = 0; m < 12; m++) {
      const at = m * BANDS + b0
      const rateHere =
        moist.monthlyRate[at] + f * (moist.monthlyRate[at + 1] - moist.monthlyRate[at])
      shares[m] = rateHere * monthlyCapacity[m * count + c]
      sum += shares[m]
    }
    for (let m = 0; m < 12; m++) {
      monthlyRain[m * count + c] =
        (sum > 0 ? (falling * shares[m]) / sum : falling / 12) +
        (lifted * monthlyCapacity[m * count + c]) / (12 * capacity[c])
    }
  }
  return { rain, monthlyRain }
}
