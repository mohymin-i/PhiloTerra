import { create } from 'zustand'
import type { LatLon } from '../lib/geo'
import { readJson, writeJson } from '../lib/storage'
import { DEFAULT_UNITS, parseUnits, type Units } from '../lib/units'
import { loadThemes, saveThemes, withTheme } from '../theme/importedThemes'
import { SYSTEM_THEME_ID, type Theme, type ThemeChoice } from '../theme/themes'
import { nowYear, type ClockFormat } from '../time/time'
import { record, redo, startHistory, undo, type TimeHistory } from './timeHistory'
import { DEFAULT_VIEW, readUrlState } from './url'

export interface Place extends LatLon {
  /** Display name, filled in by reverse geocoding or search. */
  name?: string
}

export interface MapView extends LatLon {
  zoom: number
}

export interface AppState {
  /**
   * The map's view where it last came to rest; `DEFAULT_VIEW` itself until the
   * map is moved, so links leave it out (src/state/url.ts).
   */
  view: MapView
  place: Place | null
  /**
   * Decimal astronomical year; see src/time/time.ts. Its mode (history or deep
   * time) follows from it: `timeModeOf`.
   */
  year: number
  activeLayers: string[]
  /** A one-off request for the map to fly somewhere (e.g. from search). */
  flyRequest: (MapView & { id: number }) | null
  /** How times of day are shown. A per-device preference, not part of shared links. */
  clock: ClockFormat
  /** The colour theme's id, or 'system' to follow the device (per device, see src/theme). */
  theme: ThemeChoice
  /** Themes the user has imported (per device, see src/theme/importTheme.ts). */
  importedThemes: readonly Theme[]
  /** Units of measurement for each quantity (per device, see src/lib/units.ts). */
  units: Units
  /** The moments the timeline has rested on, for Undo and Redo (src/state/timeHistory.ts). */
  timeHistory: TimeHistory
  /** Whether the timeline is hidden down to a button (per device). */
  timelineHidden: boolean

  setView(view: MapView): void
  setPlace(place: Place | null): void
  setYear(year: number): void
  toggleLayer(id: string): void
  flyTo(view: MapView): void
  setClock(clock: ClockFormat): void
  setTheme(theme: ThemeChoice): void
  /** Adds an imported theme and switches to it; false if this device won't keep it. */
  addTheme(theme: Theme): boolean
  /** Removes an imported theme, going back to the device's light or dark if it was on. */
  removeTheme(id: string): void
  setUnits(units: Units): void
  /** Theme, units and clock back to their first-visit values (imported themes stay). */
  resetPreferences(): void
  /** Jump to a saved or suggested view: place, moment and layers, then fly there. */
  goTo(target: Target): void
  /** Notes a moment the timeline came to rest on. */
  recordTime(year: number): void
  /** Back to the moment before; false if there is none. */
  undoTime(): boolean
  /** Forward to the moment last undone; false if there is none. */
  redoTime(): boolean
  setTimelineHidden(hidden: boolean): void
}

export interface Target {
  view: MapView
  place?: Place | null
  year?: number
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
  'prehistory',
  'species',
  'sealevel',
  'country',
  'landforms',
]

const initial = readUrlState(typeof window === 'undefined' ? '' : window.location.hash)

/** The theme for first-time visitors (Settings can switch to the device's). */
export const DEFAULT_THEME = 'dark'

const CLOCK_KEY = 'philoterra.clock.v1'
const THEME_KEY = 'philoterra.theme.v1'
const UNITS_KEY = 'philoterra.units.v1'
const TIMELINE_KEY = 'philoterra.timelineHidden.v1'

/** A new fly request (the id changes each time, so flying to the same view again still flies). */
const flight = (s: AppState, view: MapView) => ({ ...view, id: (s.flyRequest?.id ?? 0) + 1 })

const initialYear = initial.year ?? nowYear()

export const useAppStore = create<AppState>()((set, get) => ({
  view: initial.view ?? DEFAULT_VIEW,
  place: initial.place ?? null,
  year: initialYear,
  activeLayers: initial.activeLayers ?? DEFAULT_LAYERS,
  flyRequest: null,
  clock: readJson<unknown>(CLOCK_KEY, '24h') === '12h' ? '12h' : '24h',
  theme: (() => {
    const saved = readJson<unknown>(THEME_KEY, DEFAULT_THEME)
    return typeof saved === 'string' ? saved : DEFAULT_THEME
  })(),
  importedThemes: loadThemes(),
  units: parseUnits(readJson<unknown>(UNITS_KEY, null)),
  timeHistory: startHistory(initialYear),
  timelineHidden: readJson<unknown>(TIMELINE_KEY, false) === true,

  setView: (view) => set({ view }),
  setPlace: (place) => set({ place }),
  setYear: (year) => set({ year }),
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
  setTheme: (theme) => {
    writeJson(THEME_KEY, theme)
    set({ theme })
  },
  addTheme: (theme) => {
    const importedThemes = withTheme(get().importedThemes, theme)
    set({ importedThemes })
    get().setTheme(theme.id)
    return saveThemes(importedThemes)
  },
  removeTheme: (id) => {
    const importedThemes = get().importedThemes.filter((t) => t.id !== id)
    saveThemes(importedThemes)
    set({ importedThemes })
    if (get().theme === id) get().setTheme(SYSTEM_THEME_ID)
  },
  setUnits: (units) => {
    writeJson(UNITS_KEY, units)
    set({ units })
  },
  resetPreferences: () => {
    get().setTheme(DEFAULT_THEME)
    get().setUnits(DEFAULT_UNITS)
    get().setClock('24h')
  },
  goTo: (t) =>
    set((s) => ({
      place: t.place === undefined ? s.place : t.place,
      year: t.year ?? s.year,
      activeLayers: t.activeLayers ?? s.activeLayers,
      // A link without a view keeps the one on screen (which may be the default, fitted to it).
      flyRequest: t.view === s.view ? s.flyRequest : flight(s, t.view),
    })),
  recordTime: (year) => set((s) => ({ timeHistory: record(s.timeHistory, year) })),
  undoTime: () => {
    const h = undo(get().timeHistory, get().year)
    if (h) set({ timeHistory: h, year: h.present })
    return h !== null
  },
  redoTime: () => {
    const h = redo(get().timeHistory, get().year)
    if (h) set({ timeHistory: h, year: h.present })
    return h !== null
  },
  setTimelineHidden: (timelineHidden) => {
    writeJson(TIMELINE_KEY, timelineHidden)
    set({ timelineHidden })
  },
}))
