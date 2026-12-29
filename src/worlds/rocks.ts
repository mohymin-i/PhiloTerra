/**
 * What rock a world's land is made of, and so how readily it wears away
 * (differential weathering): hard shields stand up as uplands and headlands
 * while soft sediments beside them wear down into lowlands and bays.
 *
 * How easily rock erodes is the lithology factor L of Syvitski & Milliman
 * (2007, J. Geology 115), fitted to the sediment of 488 rivers: 0.5 for
 * granites, gneisses and shields up to 2 for soft sedimentary cover. Each
 * kind covers the share of the land they give for Earth (after Dürr et
 * al.); their 3, for loess and crushed rock, covers too little to count.
 *
 * Rock comes in provinces: crust that formed at about the same time shares
 * its rock, as Earth's geological provinces do. Crust keeps its birth date
 * wherever its plate carries it, so its rock goes with it. How wide a
 * province is in time is a choice (it makes them a few hundred km across).
 */
import { seededRandom } from './random'

/** Each kind of rock's lithology factor and its share of the land. */
export const ROCKS: readonly { factor: number; share: number }[] = [
  { factor: 0.5, share: 0.23 }, // granite, gneiss, shields
  { factor: 0.75, share: 0.05 }, // mixed, mostly hard
  { factor: 1, share: 0.17 }, // basalt and other volcanic rock, limestone
  { factor: 1.5, share: 0.05 }, // mixed, mostly soft
  { factor: 2, share: 0.5 }, // sandstone, shale, loose sediment
]
/** The land's average factor, which erosion's one tuned number stands for. */
export const MEAN_ROCK = ROCKS.reduce((sum, r) => sum + r.factor * r.share, 0)
const VOLCANIC_ROCK = 1
/** Volcanoes at least this high, m, cover the rock beneath them. */
const VOLCANIC_COVER = 300

const PROVINCE_MYR = 120
/** Crust is born from 4,000 Myr before a history starts to its end, 500 Myr after. */
const OLDEST_MYR = 4200
const PROVINCES = 40

/** The rock of each province of a world, by when its crust formed: Earth's shares, in a random order. */
export function rockProvinces(seed: string): Float32Array {
  const random = seededRandom(`${seed}/rocks`)
  const table = new Float32Array(PROVINCES)
  let filled = 0
  let share = 0
  for (const rock of ROCKS) {
    share += rock.share
    while (filled < Math.round(share * PROVINCES)) table[filled++] = rock.factor
  }
  for (let i = PROVINCES - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[table[i], table[j]] = [table[j], table[i]]
  }
  return table
}

/** How readily the rock wears away (its lithology factor) where the crust formed at `bornMyr`, from the history's start. */
export function rockFactor(provinces: Float32Array, bornMyr: number, volcanicM: number): number {
  if (volcanicM >= VOLCANIC_COVER) return VOLCANIC_ROCK
  const i = Math.floor((bornMyr + OLDEST_MYR) / PROVINCE_MYR)
  return provinces[Math.max(0, Math.min(PROVINCES - 1, i))]
}

/** What a rock is called, from its lithology factor (0 on ocean floor: basalt). */
export function rockName(factor: number): string {
  if (factor <= 0) return 'Basalt'
  if (factor < 0.6) return 'Granite and gneiss, hard to wear away'
  if (factor < 1) return 'Mostly hard rock, with some softer beds'
  if (factor < 1.25) return 'Volcanic rock and limestone'
  if (factor < 1.75) return 'Mostly soft beds, with some harder rock'
  return 'Sandstone, shale and loose sediment, easily worn away'
}

/** How hard a rock is, 0 (soft sediment) to 1 (granite), from its lithology factor. */
export const hardness = (factor: number): number => Math.max(0, Math.min(1, (2 - factor) / 1.5))
