import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  borderAt,
  borderFile,
  periodFor,
  readBorderFile,
  type BorderTopology,
} from '../data/borders'
import type { StoryLand, Regions } from '../data/stories'
import { inPart, polygonParts } from '../lib/polygons'
import { DEFAULT_LAYERS, useAppStore } from '../state/store'
import { DEFAULT_VIEW } from '../state/url'
import { data, fs } from '../worlds/testData'
import { onScreen, viewForBounds } from './camera'
import { storyFromHash, storyHash } from './link'
import { stepMs } from './pace'
import { useStoryStore } from './store'
import { STORIES } from './stories'

const read = <T>(path: string) =>
  JSON.parse(new TextDecoder().decode(fs.readFileSync(data(path)))) as T
const words = (text: string) => text.split(/\s+/).length

describe.each(STORIES.map((s) => [s.id, s] as const))('the story %s', (_, story) => {
  it('goes forward in time, with a shorter text for phones', () => {
    for (const [i, step] of story.steps.entries()) {
      if (i > 0) expect(step.when, step.title).toBeGreaterThan(story.steps[i - 1].when)
      expect(words(step.short), step.title).toBeLessThan(words(step.long.join(' ')))
      expect(words(step.short), step.title).toBeLessThanOrEqual(65)
    }
  })

  it('has every place and way it shows in view', () => {
    const used = new Set<string>()
    for (const { title, bounds, places, march = [], routes = [] } of story.steps) {
      const [west, south, east, north] = bounds
      const points = places.map((id) => {
        used.add(id)
        expect(story.places[id], `${title}: ${id}`).toBeDefined()
        return [story.places[id].lat, story.places[id].lon]
      })
      for (const [lat, lon] of [...points, ...march, ...routes.flat()]) {
        // (A view across the Pacific ends past 180° east.)
        const across = lon > west ? lon : lon + 360
        const inside = across > west && across < east && lat > south && lat < north
        expect(inside, `${title}: ${lat}, ${lon}`).toBe(true)
      }
    }
    expect(Object.keys(story.places).filter((id) => !used.has(id))).toEqual([])
  })

  it('explains every dot and circle in its key', () => {
    for (const { kind, name, people } of Object.values(story.places)) {
      expect(story.key[kind], name).toBeTruthy()
      if (people) expect(story.peopleNote).toBeTruthy()
    }
    if (story.steps.some((s) => s.march || s.routes)) expect(story.routeNote).toBeTruthy()
  })

  it('leaves each step time to be read', () => {
    for (const step of story.steps) {
      expect(stepMs(step, true), step.title).toBeGreaterThanOrEqual(9000)
      expect(stepMs(step, false), step.title).toBeGreaterThan(stepMs(step, true))
      expect(stepMs(step, false), step.title).toBeLessThanOrEqual(62_000)
    }
  })

  it.runIf(story.follows)(
    'lights up the land won in each step, as the borders shipped have it',
    () => {
      const { gained } = read<StoryLand>(`stories/${story.id}.json`)
      expect(gained).toHaveLength(story.steps.length)
      const files = new Map<string, ReturnType<typeof readBorderFile>>()
      const follows = (when: number, lat: number, lon: number) => {
        const period = periodFor(when)!
        const name = borderFile(period)
        if (!files.has(name))
          files.set(name, readBorderFile(read<BorderTopology>(`borders/${name}.json`)))
        const at = borderAt(files.get(name)!(period), lat, lon)
        return at !== null && story.follows!.includes(at.properties.NAME)
      }
      const wrong: string[] = []
      for (let i = 1; i < story.steps.length; i++) {
        const [before, now] = [story.steps[i - 1].when, story.steps[i].when]
        for (const [id, { lat, lon }] of Object.entries(story.places)) {
          const won = follows(now, lat, lon) && !follows(before, lat, lon)
          const land = gained[i]
          const lit = !!land && polygonParts(land.geometry).some((p) => inPart(lon, lat, p))
          // (A harbour can lie just off the coast as the borders draw it: won, but not on lit land.)
          if (lit && !won) wrong.push(`${id} is lit in step ${i + 1}`)
          if (won && !land) wrong.push(`${id} is won in step ${i + 1}, where nothing is lit`)
        }
      }
      expect(wrong).toEqual([])
    },
  )
})

it('lists the stories by when they start', () => {
  const starts = STORIES.map((s) => s.steps[0].when)
  expect(starts).toEqual(starts.toSorted((a, b) => a - b))
  expect(STORIES.map((s) => s.id)).toEqual([
    'bantu',
    'polynesia',
    'bronze-age-collapse',
    'qin',
    'alexander',
    'sulla',
    'caesar',
    'han-fall',
    'rome',
    'black-death',
    'slave-trade',
    'sengoku',
    'mughals',
    'silver',
    'industry',
    'american-revolution',
    'latin-america',
    'haiti',
    'civil-war-prelude',
    'votes-for-women',
    'civil-rights',
    'great-migration',
  ])
})

it('marks regions that are on the map', () => {
  const namesOf = (set: string) =>
    read<Regions>(`stories/${set}.json`).features.map((f) => f.properties.name)
  const regions = { 'us-states': namesOf('us-states'), japan: namesOf('japan') }
  expect(regions['us-states']).toHaveLength(51)
  expect(regions.japan).toHaveLength(45)
  for (const story of STORIES)
    for (const step of story.steps)
      for (const name of step.marks?.names ?? [])
        expect(story.regions && regions[story.regions], step.title).toContain(name)
})

it('marks countries that the borders of the moment have', () => {
  for (const story of STORIES)
    for (const { title, when, countries } of story.steps) {
      if (!countries) continue
      const period = periodFor(when)!
      const { areas } = readBorderFile(read<BorderTopology>(`borders/${borderFile(period)}.json`))(
        period,
      )
      const names = areas.features.map((f) => f.properties.NAME)
      for (const name of countries.names) expect(names, title).toContain(name)
    }
})

it('counts the people of the slave trade as SlaveVoyages does', () => {
  const trade = STORIES.find((s) => s.id === 'slave-trade')!
  const sum = (side: string) =>
    Object.entries(trade.places)
      .filter(([id]) => id.startsWith(side))
      .reduce((n, [, p]) => n + (p.people ?? 0), 0)
  expect(Math.abs(sum('from') - 12_521_337)).toBeLessThan(10)
  // Less the 164,000 or so landed in Europe and elsewhere in Africa.
  expect(sum('to')).toBeGreaterThan(10_702_654 - 170_000)
  expect(sum('to')).toBeLessThan(10_702_654)
})

describe('Alexander’s story', () => {
  it('wins each region in its own step', () => {
    const { gained } = read<StoryLand>('stories/alexander.json')
    const step = (lat: number, lon: number) =>
      gained.flatMap((land, i) =>
        land && polygonParts(land.geometry).some((p) => inPart(lon, lat, p)) ? [i + 1] : [],
      )
    expect(step(40.5, 23.3)).toEqual([2]) // Chalcidice
    expect(step(38.49, 28.3)).toEqual([6]) // Lydia
    expect(step(39.65, 31.99)).toEqual([7]) // Phrygia
    expect(step(29.85, 31.1)).toEqual([8]) // Egypt
    expect(step(32.54, 44.42)).toEqual([9]) // Babylonia
    expect(step(30.5, 53)).toEqual([10]) // Persis
    expect(step(39.65, 66.96)).toEqual([11]) // Sogdiana
    expect(step(32.8, 73)).toEqual([12]) // the Punjab
    expect(step(25.6, 68.3)).toEqual([14]) // the lower Indus
  })
})

describe('the camera', () => {
  it('keeps each view to what one side of the globe shows', () => {
    for (const story of STORIES)
      for (const { bounds, title } of story.steps)
        expect(bounds[2] - bounds[0], title).toBeLessThanOrEqual(165)
  })

  it('shows all of a step’s bounds on any screen', () => {
    for (const story of STORIES)
      for (const { bounds, title } of story.steps)
        for (const [width, height, mapHeight] of [
          [1000, 800, 850],
          [390, 380, 844],
          [420, 340, 390],
        ]) {
          const view = viewForBounds(bounds, { width, height }, mapHeight, 36.87)
          const [w, s, e, n] = bounds
          const corners = [[w, s], [w, n], [e, s], [e, n], [(w + e) / 2, n], [(w + e) / 2, s], [w, (s + n) / 2], [e, (s + n) / 2]] as const // prettier-ignore
          const at = onScreen(corners, view, mapHeight, 36.87)
          const [xs, ys] = [at.map(([x]) => Math.abs(x)), at.map(([, y]) => Math.abs(y))]
          expect(Math.max(...xs), title).toBeLessThanOrEqual(width / 2)
          expect(Math.max(...ys), title).toBeLessThanOrEqual(height / 2)
          // …and no smaller than it must be.
          const fill = Math.max((2 * Math.max(...xs)) / width, (2 * Math.max(...ys)) / height)
          expect(fill, title).toBeGreaterThan(0.8)
        }
  })
})

describe('links to a story', () => {
  const story = STORIES.find((s) => s.id === 'alexander')!
  it('open it at a step', () => {
    expect(storyHash(story, 6)).toBe('#story=alexander.7')
    expect(storyFromHash('#story=alexander.7')).toEqual({ story, step: 6 })
    expect(storyFromHash('#story=alexander')).toEqual({ story, step: 0 })
  })
  it('are told apart from other links, and from stories there aren’t', () => {
    expect(storyFromHash('#v=1,2,3&t=-300')).toBeNull()
    for (const bad of ['alexander.0', 'alexander.99', 'atlantis.1', 'alexander.x', ''])
      expect(storyFromHash(`#story=${bad}`), bad).toBe('unknown')
  })
})

describe('telling a story', () => {
  const story = STORIES.find((s) => s.id === 'alexander')!
  const before = {
    view: { lat: 10, lon: 20, zoom: 5 },
    place: { lat: 10, lon: 20, name: 'Somewhere' },
    year: 1492.5,
    activeLayers: ['people', 'borders'],
  }
  const app = () => useAppStore.getState()
  afterEach(() => {
    vi.useRealTimers()
    useStoryStore.getState().drop()
  })

  it('sets each step’s moment, and puts everything back on closing', () => {
    useAppStore.setState(before)
    useStoryStore.getState().open(story)
    expect(app()).toMatchObject({
      place: null,
      year: story.steps[0].when,
      activeLayers: ['borders'],
    })
    useStoryStore.getState().goToStep(3)
    expect(app().year).toBe(story.steps[3].when)
    useStoryStore.getState().close()
    expect(useStoryStore.getState().story).toBeNull()
    expect(app()).toMatchObject(before)
    expect(app().flyRequest).toMatchObject(before.view)
  })

  it('goes to the whole Earth of today when it was opened from a link', () => {
    useAppStore.setState(before)
    useStoryStore.getState().open(story, 4, true)
    useStoryStore.getState().close()
    expect(app().activeLayers).toEqual(DEFAULT_LAYERS)
    expect(app().place).toBeNull()
    expect(app().year).toBeGreaterThan(2000)
    expect(app().flyRequest).toMatchObject(DEFAULT_VIEW)
  })

  it('can end where the visitor looks round for themselves', () => {
    useAppStore.setState(before)
    useStoryStore.getState().open(story, 15)
    useStoryStore.getState().explore()
    expect(useStoryStore.getState().story).toBeNull()
    expect(app()).toMatchObject({ place: { name: 'Babylon' }, year: story.explore.when })
  })

  it('stays within its steps, and stops playing at the last', () => {
    const s = () => useStoryStore.getState()
    s().open(story)
    s().goToStep(-1)
    expect(s().step).toBe(0)
    s().setPlaying(true)
    s().goToStep(1)
    expect(s().playing).toBe(true)
    s().goToStep(story.steps.length - 1)
    expect(s().playing).toBe(false)
    s().goToStep(story.steps.length)
    expect(s().step).toBe(story.steps.length - 1)
  })
})
