import { create } from 'zustand'
import type { LatLon } from '../lib/geo'
import { readJson, writeJson } from '../lib/storage'
import { nowYear, type ClockFormat, type TimeMode } from '../time/time'
import { readUrlState } from './url'

export interface Place extends LatLon {
  /** Display name, filled in by reverse geocoding or search. */
  name?: string
}

export interface MapView extends LatLon {
  zoom: number
}

export interface AppState {
  view: MapView
  place: Place | null
  /** Decimal astronomical year; see src/time/time.ts. */
  year: number
  timeMode: TimeMode
  activeLayers: string[]
  /** A one-off request for the map to fly somewhere (e.g. from search). */
  flyRequest: (MapView & { id: number }) | null
  /** How times of day are shown. A per-device preference, not part of shared links. */
  clock: ClockFormat

  setView(view: MapView): void
  setPlace(place: Place | null): void
  setYear(year: number): void
  setTimeMode(mode: TimeMode): void
  toggleLayer(id: string): void
  flyTo(view: MapView): void
  setClock(clock: ClockFormat): void
  /** Jump to a saved or suggested view: place, moment and layers, then fly there. */
  goTo(target: Target): void
}

export interface Target {
  view: MapView
  place?: Place | null
  year?: number
  timeMode?: TimeMode
  activeLayers?: string[]
}

/** Layer ids (see src/layers/registry.ts) on for first-time visitors; a shared URL overrides this. */
export const DEFAULT_LAYERS = [
  'wikipedia',
  'weather',
  'sky',
  'photos',
  'people',
  'events',
  'borders',
  'deeptime',
  'species',
  'sealevel',
  'country',
]

export const DEFAULT_VIEW: MapView = { lat: 20, lon: 0, zoom: 1.5 }

const initial = readUrlState(typeof window === 'undefined' ? '' : window.location.hash)

const CLOCK_KEY = 'philoterra.clock.v1'

/** A new fly request (the id changes each time, so flying to the same view again still flies). */
const flight = (s: AppState, view: MapView) => ({ ...view, id: (s.flyRequest?.id ?? 0) + 1 })

export const useAppStore = create<AppState>()((set) => ({
  view: initial.view ?? DEFAULT_VIEW,
  place: initial.place ?? null,
  year: initial.year ?? nowYear(),
  timeMode: initial.timeMode ?? 'historical',
  activeLayers: initial.activeLayers ?? DEFAULT_LAYERS,
  flyRequest: null,
  clock: readJson<unknown>(CLOCK_KEY, '24h') === '12h' ? '12h' : '24h',

  setView: (view) => set({ view }),
  setPlace: (place) => set({ place }),
  setYear: (year) => set({ year }),
  setTimeMode: (timeMode) => set({ timeMode }),
  toggleLayer: (id) =>
    set((s) => ({
      activeLayers: s.activeLayers.includes(id)
        ? s.activeLayers.filter((l) => l !== id)
        : [...s.activeLayers, id],
    })),
  flyTo: (view) => set((s) => ({ flyRequest: flight(s, view) })),
  setClock: (clock) => {
    writeJson(CLOCK_KEY, clock)
    set({ clock })
  },
  goTo: (t) =>
    set((s) => ({
      place: t.place === undefined ? s.place : t.place,
      year: t.year ?? s.year,
      timeMode: t.timeMode ?? s.timeMode,
      activeLayers: t.activeLayers ?? s.activeLayers,
      flyRequest: flight(s, t.view),
    })),
}))
