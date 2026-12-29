/**
 * A world's almanac: facts about the whole planet at one moment, for the
 * Almanac panel. Its land and seas and how big they are, its highest and
 * deepest ground, its plates and how fast they move, its climate zones
 * and extremes, and its biggest rivers and lakes. Every place comes with
 * where it is, so the panel can show it on the map, and the names of the
 * regions it lies in.
 */
import { koppen, type KoppenGroup } from './biomes'
import type { Climate } from './climate'
import { cellLatLon, type Grid } from './grid'
import type { Frame } from './history'
import { openSea, type Hydrology } from './hydrology'
import { landformAt, type LandformKind } from './landforms'
import { plateRegions, regionNear, SEA_MIN, type FrameRegions, type Region } from './regions'
import { CRUST, plateVelocity } from './tectonics'
import { boundaryLengths, type BoundaryLengths } from './vectors'
import { RIVER_MIN } from './vectors'

/** A spot to show on the map, and the named regions it lies in. */
export interface Place {
  lat: number
  lon: number
  /** Its landmass and range on land; its ocean or sea at sea, or around an island too small to name. */
  land?: string
  range?: string
  water?: string
}

/** A named continent, island, ocean, sea or range. */
export interface Area extends Place {
  name: string
  areaKm2: number
  /** Its share of the planet's surface. */
  share: number
}

/** The highest or lowest spot of somewhere, by the height drawn on the map. */
export interface Peak extends Place {
  heightM: number
  landform: LandformKind
}

export interface Range extends Area {
  highest: Peak
}

export interface PlateFact extends Place {
  name: string
  share: number
  /** The share of the plate that is continental crust. */
  continental: number
  /** How fast its ground moves, on average over the plate, cm a year. */
  speedCmPerYear: number
}

/** The place with the most or least of something (a temperature, rain). */
export interface Extreme extends Place {
  value: number
}

/** A river at its mouth. */
export interface River extends Place {
  /** m³/s. */
  flow: number
  /** The land it drains, km². */
  basinKm2: number
  /** It ends in an inland sea, with no way through to the ocean (like the Caspian). */
  inland: boolean
}

export interface Lake extends Place {
  areaKm2: number
  /** A lake with no outlet, which only evaporates (salt), or one that overflows (fresh). */
  salt: boolean
}

export interface AlmanacClimate {
  regime: Climate['regime']
  /** °C and mm a year, over the whole surface. */
  meanTemperature: number
  meanRain: number
  /** The share of the land in each Köppen–Geiger group. */
  zones: Record<KoppenGroup, number>
  /** The share of the land, and of the sea, under ice all year. */
  landIce: number
  seaIce: number
  /** The land with the highest and lowest yearly mean temperature (°C), and the most and least rain (mm). */
  warmest?: Extreme
  coldest?: Extreme
  wettest?: Extreme
  driest?: Extreme
}

export interface AlmanacWater {
  /** The biggest rivers reaching the sea, inland seas included, biggest first. */
  rivers: River[]
  /** The biggest lakes, biggest first. */
  lakes: Lake[]
  /** The share of the land whose water never reaches the ocean. */
  closed: number
}

export interface Almanac {
  /** The planet's surface, km². */
  areaKm2: number
  /** How far apart the grid's cells are, km: what heights are averaged over. */
  cellKm: number
  /** The share of the surface above the sea. */
  landShare: number
  continents: Area[]
  /** Named islands: how many, and the biggest. */
  islandCount: number
  islands: Area[]
  /** Oceans and named seas, biggest first. */
  waters: Area[]
  ranges: Range[]
  highest: Peak
  deepest: Peak
  /** Biggest first. */
  plates: PlateFact[]
  boundaries: BoundaryLengths
  climate: AlmanacClimate
  water: AlmanacWater
}

/**
 * Earth's figures, to set a world's beside. Heights are Earth's own averaged
 * over the same grid (almanac.test.ts checks them); zones are shares of the
 * land from Peel, Finlayson & McMahon 2007, Hydrol. Earth Syst. Sci. 11;
 * Everest's height is the 2020 survey's.
 */
export const EARTH = {
  landShare: 0.29,
  highestM: 5350,
  deepestM: -7290,
  everestM: 8849,
  /** Subduction zones, km (Bird 2003, Geochem. Geophys. Geosyst., as EarthByte quotes it). */
  trenchesKm: 61_900,
  /** The mid-ocean ridge system, km (NOAA Ocean Exploration: “nearly 65,000”). */
  ridgesKm: 65_000,
  zones: { A: 0.19, B: 0.302, C: 0.134, D: 0.246, E: 0.128 } as Record<KoppenGroup, number>,
}

/** Islands, ranges, rivers and lakes listed (the panel lists every continent, ocean and sea). */
const LISTED = 5
/** The highest (or lowest) cells whose drawn heights are compared for the highest (lowest) spot. */
const CANDIDATES = 32

export function almanac(
  grid: Grid,
  frame: Frame,
  radiusKm: number,
  regions: FrameRegions,
  seed: string,
  climate: Climate,
  water: Hydrology,
  /** The height drawn on the map at a cell's centre, m (as the panel reports it when tapped there). */
  drawnHeight: (cell: number) => number = (cell) => frame.elevation[cell],
): Almanac {
  const { count } = grid
  const { elevation } = frame
  const areaKm2 = 4 * Math.PI * radiusKm ** 2
  const cellKm2 = areaKm2 / count

  const place = (cell: number, wet = elevation[cell] <= 0): Place => {
    const { lat, lon } = cellLatLon(grid, cell)
    const sea = () => regionNear(regions, grid, 'water', cell)?.name
    if (wet) return { lat, lon, water: sea() }
    const land = regions.member.land[cell]
    const range = regions.member.range[cell]
    return {
      lat,
      lon,
      land: land ? regions.land[land - 1].name : undefined,
      range: range ? regions.range[range - 1].name : undefined,
      water: land ? undefined : sea(),
    }
  }
  const area = (r: Region): Area => ({
    ...place(r.cell, r.kind === 'ocean' || r.kind === 'sea'),
    name: r.name,
    areaKm2: r.share * areaKm2,
    share: r.share,
  })
  const peak = (cell: number, heightM = drawnHeight(cell)): Peak => ({
    ...place(cell, heightM <= 0),
    heightM,
    landform: landformAt(frame, grid, cell, radiusKm, heightM).kind,
  })

  let land = 0
  for (let c = 0; c < count; c++) if (elevation[c] > 0) land++

  // The highest and deepest spots: of the cells highest (deepest) on
  // average, the one drawn highest (deepest) at its centre.
  const byHeight = Array.from({ length: count }, (_, c) => c).sort(
    (a, b) => elevation[b] - elevation[a],
  )
  const extremeOf = (cells: number[], sign: number) => {
    let best = cells[0]
    let bestHeight = drawnHeight(best)
    for (const c of cells.slice(1)) {
      const h = drawnHeight(c)
      if (sign * h > sign * bestHeight) [best, bestHeight] = [c, h]
    }
    return peak(best, bestHeight)
  }

  // Each range's cells, highest first: the map bends its edges by part of a
  // cell, so a narrow range's highest cell can be drawn under the sea.
  const rangeCells: number[][] = regions.range.map(() => [])
  for (const c of byHeight) {
    const r = regions.member.range[c] - 1
    if (r >= 0) rangeCells[r].push(c)
  }

  const islands = regions.land.filter((r) => r.kind === 'island')
  return {
    areaKm2,
    cellKm: grid.spacing * radiusKm,
    landShare: land / count,
    continents: regions.land.filter((r) => r.kind === 'continent').map(area),
    islandCount: islands.length,
    islands: islands.slice(0, LISTED).map(area),
    waters: regions.water.map(area),
    ranges: regions.range
      .slice(0, LISTED)
      .map((r, i) => ({ ...area(r), highest: extremeOf(rangeCells[i].slice(0, CANDIDATES), 1) })),
    highest: extremeOf(byHeight.slice(0, CANDIDATES), 1),
    deepest: extremeOf(byHeight.slice(-CANDIDATES), -1),
    plates: plateFacts(grid, frame, radiusKm, seed),
    boundaries: boundaryLengths(grid, frame, radiusKm),
    climate: climateFacts(grid, elevation, climate, place, (c) => drawnHeight(c) > 0),
    water: waterFacts(grid, frame, water, cellKm2, regions, place),
  }
}

function plateFacts(grid: Grid, frame: Frame, radiusKm: number, seed: string): PlateFact[] {
  const { xyz } = grid
  const speed = new Float64Array(frame.plates.length)
  const continental = new Float64Array(frame.plates.length)
  const cells = new Float64Array(frame.plates.length)
  for (let c = 0; c < grid.count; c++) {
    const p = frame.plate[c]
    const [vx, vy, vz] = plateVelocity(
      frame.plates[p],
      xyz[3 * c],
      xyz[3 * c + 1],
      xyz[3 * c + 2],
      radiusKm,
    )
    speed[p] += Math.hypot(vx, vy, vz)
    continental[p] += frame.crust[c] === CRUST.continental ? 1 : 0
    cells[p]++
  }
  return plateRegions(grid, frame, seed)
    .map((r) => ({
      ...cellLatLon(grid, r.cell),
      name: r.name,
      share: r.share,
      continental: continental[r.id] / cells[r.id],
      // km per million years is 0.1 cm a year.
      speedCmPerYear: (speed[r.id] / cells[r.id]) * 0.1,
    }))
    .sort((a, b) => b.share - a.share)
}

function climateFacts(
  grid: Grid,
  elevation: Int16Array,
  climate: Climate,
  place: (cell: number, wet?: boolean) => Place,
  /** Whether the map draws a land cell's centre as land: near a ragged coast it can be sea. */
  drawnDry: (cell: number) => boolean,
): AlmanacClimate {
  const { count } = grid
  const zones: Record<KoppenGroup, number> = { A: 0, B: 0, C: 0, D: 0, E: 0 }
  let land = 0
  let landIce = 0
  let seaIce = 0
  let warmest = -1
  let coldest = -1
  let wettest = -1
  let driest = -1
  const mean = new Float32Array(count)
  const months = new Array<number>(12)
  const rains = new Array<number>(12)
  for (let c = 0; c < count; c++) {
    let sum = 0
    for (let m = 0; m < 12; m++) {
      months[m] = climate.monthly[m * count + c]
      rains[m] = climate.monthlyRain[m * count + c]
      sum += months[m]
    }
    mean[c] = sum / 12
    if (elevation[c] <= 0) {
      seaIce += climate.ice[c]
      continue
    }
    land++
    landIce += climate.ice[c]
    zones[koppen(months, rains).group]++
    // The places it leads to must be on land when the map flies there.
    if (!drawnDry(c)) continue
    if (warmest < 0 || mean[c] > mean[warmest]) warmest = c
    if (coldest < 0 || mean[c] < mean[coldest]) coldest = c
    if (wettest < 0 || climate.rain[c] > climate.rain[wettest]) wettest = c
    if (driest < 0 || climate.rain[c] < climate.rain[driest]) driest = c
  }
  for (const g of Object.keys(zones) as KoppenGroup[]) zones[g] = land ? zones[g] / land : 0
  const extreme = (c: number, value: ArrayLike<number>) =>
    c < 0 ? undefined : { ...place(c), value: value[c] }
  return {
    regime: climate.regime,
    meanTemperature: climate.meanTemperature,
    meanRain: climate.meanRain,
    zones,
    landIce: land ? landIce / land : 0,
    seaIce: count > land ? seaIce / (count - land) : 0,
    warmest: extreme(warmest, mean),
    coldest: extreme(coldest, mean),
    wettest: extreme(wettest, climate.rain),
    driest: extreme(driest, climate.rain),
  }
}

/**
 * The sea cells of inland seas: continent sunk below sea level with no way
 * through to the ocean floor (`openSea`), big enough to be a named sea.
 * Smaller pockets count as the sea, as most are gulfs and estuaries whose
 * way out is narrower than a cell: read off Earth's heights, the Ob's
 * estuary, the Persian Gulf and the White Sea, with only the Caspian bigger.
 */
function inlandSeas(grid: Grid, elevation: Int16Array, crust: Uint8Array): Uint8Array {
  const { count, offsets, neighbors } = grid
  const open = openSea(grid, elevation, crust)
  const inland = new Uint8Array(count)
  const seen = new Uint8Array(count)
  for (let s = 0; s < count; s++) {
    if (seen[s] || open[s] || elevation[s] > 0) continue
    seen[s] = 1
    const cells = [s]
    // The list grows as the pocket is followed outwards.
    for (const c of cells) {
      for (let k = offsets[c]; k < offsets[c + 1]; k++) {
        const n = neighbors[k]
        if (seen[n] || open[n] || elevation[n] > 0) continue
        seen[n] = 1
        cells.push(n)
      }
    }
    if (cells.length >= SEA_MIN * count) for (const c of cells) inland[c] = 1
  }
  return inland
}

function waterFacts(
  grid: Grid,
  { elevation, crust }: Frame,
  water: Hydrology,
  cellKm2: number,
  regions: FrameRegions,
  place: (cell: number, wet?: boolean) => Place,
): AlmanacWater {
  const { count, offsets, neighbors } = grid
  const { downstream, discharge, lake } = water
  const isLand = (c: number) => elevation[c] > 0
  const inland = inlandSeas(grid, elevation, crust)

  // How much land drains through each cell, in cells: upstream first.
  const basin = new Float64Array(count)
  const waiting = new Uint32Array(count)
  for (let c = 0; c < count; c++) {
    const d = downstream[c]
    if (isLand(c) && d >= 0 && isLand(d)) waiting[d]++
  }
  const ready: number[] = []
  for (let c = 0; c < count; c++) if (isLand(c) && waiting[c] === 0) ready.push(c)
  let land = 0
  let closed = 0
  const mouths: number[] = []
  while (ready.length) {
    const c = ready.pop()!
    basin[c]++
    land++
    const d = downstream[c]
    if (d >= 0 && isLand(d)) {
      basin[d] += basin[c]
      if (--waiting[d] === 0) ready.push(d)
    } else {
      if (d >= 0) mouths.push(c)
      // Ends in an inland sea or a lake with no outlet, or dries up in a basin.
      if (d < 0 || inland[d]) closed += basin[c]
    }
  }

  const rivers = mouths
    .filter((c) => discharge[c] >= RIVER_MIN)
    .sort((a, b) => discharge[b] - discharge[a])
    .slice(0, LISTED)
    .map((c) => ({
      ...place(c, false),
      // The sea it reaches, from the sea cell it flows into.
      water: regionNear(regions, grid, 'water', downstream[c])?.name,
      flow: discharge[c],
      basinKm2: basin[c] * cellKm2,
      inland: inland[downstream[c]] === 1,
    }))

  // Lakes: lake cells joined to each other, placed at their lowest cell.
  const seen = new Uint8Array(count)
  const lakes: { lake: Lake; cells: number }[] = []
  for (let s = 0; s < count; s++) {
    if (!lake[s] || seen[s]) continue
    seen[s] = 1
    const stack = [s]
    let cells = 0
    let lowest = s
    while (stack.length) {
      const c = stack.pop()!
      cells++
      if (elevation[c] < elevation[lowest]) lowest = c
      for (let k = offsets[c]; k < offsets[c + 1]; k++) {
        const n = neighbors[k]
        if (lake[n] && !seen[n]) {
          seen[n] = 1
          stack.push(n)
        }
      }
    }
    lakes.push({
      lake: { ...place(lowest, false), areaKm2: cells * cellKm2, salt: lake[s] === 2 },
      cells,
    })
  }
  lakes.sort((a, b) => b.cells - a.cells)

  return {
    rivers,
    lakes: lakes.slice(0, LISTED).map((l) => l.lake),
    closed: land ? closed / land : 0,
  }
}
