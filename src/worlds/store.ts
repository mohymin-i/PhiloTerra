/**
 * Which invented world is open, if any. Kept apart from the Earth store:
 * opening a world doesn't touch the Earth view, so closing it returns to
 * the same place and moment. The URL hash carries it (src/state/syncUrl.ts).
 */
import { create } from 'zustand'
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
  /** A new Earth-like world with a fresh name. */
  openNew(): void
  showInvalid(reason: string): void
  close(): void
}

/** A fresh name, drawn from the clock and Math.random: only the name needs to be random. */
export function newWorldParams(): WorldParams {
  const seed = inventName(seededRandom(`${Date.now()}/${Math.random()}`))
  return { seed, ...DEFAULT_PARAMS }
}

export const useWorldStore = create<WorldStore>()((set) => ({
  world: { status: 'closed' },
  open: (params) => set({ world: { status: 'open', params } }),
  openNew: () => set({ world: { status: 'open', params: newWorldParams() } }),
  showInvalid: (reason) => set({ world: { status: 'invalid', reason } }),
  close: () => set({ world: { status: 'closed' } }),
}))
