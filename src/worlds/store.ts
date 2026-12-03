/**
 * Which invented world is open, if any. Kept apart from the Earth store:
 * opening a world doesn't touch the Earth view, so closing it returns to
 * the same place and moment. The URL hash carries it (src/state/syncUrl.ts).
 */
import { create } from 'zustand'
import { readJson, writeJson } from '../lib/storage'
import { inventName } from './names'
import { DEFAULT_PARAMS, type WorldParams } from './params'
import { seededRandom } from './random'

export type WorldState =
  | { status: 'closed' }
  | { status: 'open'; params: WorldParams }
  /** A link to a world that couldn't be read. */
  | { status: 'invalid'; reason: string }

interface WorldStore {
  world: WorldState
  open(params: WorldParams): void
  /** From Explore: FIRST_WORLD the first time on this device, then a new world each time. */
  openFromExplore(): void
  /** A new Earth-like world with a fresh name. */
  openNew(): void
  showInvalid(reason: string): void
  close(): void
}

/** The first world people see, so everyone starts from the same one. */
export const FIRST_WORLD = 'Cthonia'
/** Set on this device once FIRST_WORLD has been opened from Explore. */
const SEEN_KEY = 'philoterra.firstWorldSeen.v1'

/** A fresh name, drawn from the clock and Math.random: only the name needs to be random. */
export function newWorldParams(): WorldParams {
  const seed = inventName(seededRandom(`${Date.now()}/${Math.random()}`))
  return { seed, ...DEFAULT_PARAMS }
}

export const useWorldStore = create<WorldStore>()((set, get) => ({
  world: { status: 'closed' },
  open: (params) => set({ world: { status: 'open', params } }),
  openFromExplore: () => {
    if (readJson(SEEN_KEY, false)) return get().openNew()
    writeJson(SEEN_KEY, true)
    get().open({ seed: FIRST_WORLD, ...DEFAULT_PARAMS })
  },
  openNew: () => set({ world: { status: 'open', params: newWorldParams() } }),
  showInvalid: (reason) => set({ world: { status: 'invalid', reason } }),
  close: () => set({ world: { status: 'closed' } }),
}))
