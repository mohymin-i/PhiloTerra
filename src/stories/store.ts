/**
 * The story being told, if any. It takes the app over: each step sets the
 * moment and shows the borders alone, and closing it puts back the view,
 * place, moment and layers from before.
 */
import { create } from 'zustand'
import { DEFAULT_LAYERS, useAppStore, type Target } from '../state/store'
import { DEFAULT_VIEW } from '../state/url'
import { nowYear } from '../time/time'
import { useWorldStore } from '../worlds/store'
import type { Story } from './types'

/** All a story's map needs: the coastlines of the time are always on. */
const STORY_LAYERS = ['borders']

interface StoryStore {
  story: Story | null
  /** From 0. */
  step: number
  playing: boolean
  /** A place's note is open on the map, so Play waits. */
  reading: boolean
  /** What closing goes back to. */
  before: Target | null
  /** Opens a story, or goes to a step of it. From a link there is nothing to go back to. */
  open(story: Story, step?: number, fromLink?: boolean): void
  /** To a step, within the story; Play stops at the last. */
  goToStep(step: number): void
  setPlaying(playing: boolean): void
  setReading(reading: boolean): void
  /** Closes it and returns to where the visitor was. */
  close(): void
  /** Closes it at the place and moment it suggests, in the app itself. */
  explore(): void
  /** Closes it and leaves the map to what comes next, such as another link. */
  drop(): void
}

const CLOSED = { story: null, step: 0, playing: false, reading: false, before: null }

export const useStoryStore = create<StoryStore>()((set, get) => {
  const show = (story: Story, step: number) =>
    useAppStore.setState({
      place: null,
      year: story.steps[step].when,
      activeLayers: STORY_LAYERS,
    })
  const leave = (target: Target) => {
    set(CLOSED)
    const app = useAppStore.getState()
    app.goTo(target)
    // `goTo` doesn't fly to the view the app already has, but the story has moved the map off it.
    if (target.view === app.view) app.flyTo(target.view)
  }
  return {
    ...CLOSED,
    open: (story, step = 0, fromLink = false) => {
      const { view, place, year, activeLayers } = useAppStore.getState()
      const before = get().story
        ? get().before
        : fromLink
          ? { view: DEFAULT_VIEW, place: null, year: nowYear(), activeLayers: DEFAULT_LAYERS }
          : { view, place, year, activeLayers }
      useWorldStore.getState().close()
      set({ story, step, playing: false, reading: false, before })
      show(story, step)
    },
    goToStep: (step) => {
      const { story, playing } = get()
      if (!story?.steps[step]) return
      set({ step, reading: false, playing: playing && step < story.steps.length - 1 })
      show(story, step)
    },
    setPlaying: (playing) => set({ playing }),
    setReading: (reading) => set({ reading }),
    close: () => {
      const { before } = get()
      if (before) leave(before)
    },
    explore: () => {
      const { story, before } = get()
      if (!story) return
      const { name, lat, lon, zoom, when } = story.explore
      leave({
        view: { lat, lon, zoom },
        place: { name, lat, lon },
        year: when,
        activeLayers: before?.activeLayers?.includes('borders')
          ? before.activeLayers
          : DEFAULT_LAYERS,
      })
    },
    drop: () => set(CLOSED),
  }
})
