/** A story: a series of events told as steps on the globe, each with its moment, view and text. */

/**
 * `outbreak` is a place an epidemic reached, `killing` one where people were killed or attacked,
 * `settlement` one that people on the move settled.
 */
export type PlaceKind =
  'battle' | 'siege' | 'outbreak' | 'killing' | 'city' | 'settlement' | 'event'

/** The kinds of place that stay on the map after their step, where a story `lingers`. */
export const staysOn = (kind: PlaceKind) => kind === 'outbreak' || kind === 'settlement'

/** What a place's dot stands for: the kinds that did harm share a colour. */
export type DotKind = 'harm' | 'city' | 'event'

export const dotOf = (kind: PlaceKind): DotKind =>
  kind === 'settlement' ? 'city' : kind === 'city' || kind === 'event' ? kind : 'harm'

/** Somewhere a step names on the map; a tap shows its note. */
export interface StoryPlace {
  /** The name at the time. */
  name: string
  kind: PlaceKind
  lat: number
  lon: number
  /** How many people a circle round it stands for, by its area. */
  people?: number
  /** What happened there and when, and today's name where it differs. */
  note: string
  /** Its English Wikipedia article's title. */
  wiki: string
}

export interface StoryPicture {
  /** The file's name on Wikimedia Commons, which gives its author and licence. */
  file: string
  /** What it is, and when it was made: most pictures of a story are much later than it. */
  caption: string
  /** What it shows, for those who can't see it. */
  alt: string
}

/** A stop on the way, [latitude, longitude]; past 180° east the longitude goes on, so a way can cross the Pacific. */
export type Stop = readonly [lat: number, lon: number]

/** West, south, east, north, in degrees; east is past 180 where the view crosses the Pacific. */
export type Bounds = readonly [number, number, number, number]

export interface StoryStep {
  title: string
  /** The moment the map shows, a decimal astronomical year. */
  when: number
  /** The time the step covers, as the card gives it. */
  date: string
  /** What the map must show, whatever the screen. */
  bounds: Bounds
  /** The text on a big screen, a paragraph each. */
  long: readonly string[]
  /** The same step in a few sentences, for phones. */
  short: string
  /** What isn't certain: where the sources are late or disagree. */
  uncertain?: string
  picture: StoryPicture
  /** Wikipedia articles to read on with. */
  reading: readonly string[]
  /** Ids of the story's places named in this step. */
  places: readonly string[]
  /** The stops the army made in this step, carrying on from the step before. */
  march?: readonly Stop[]
  /** The army's way is no longer drawn from this step on, as its war is over. */
  marchOver?: true
  /** Ways followed in this step, each on its own, all at once: ships' crossings, say. */
  routes?: readonly (readonly Stop[])[]
  /** Of the story's `regions`, those to mark, by name, and what marks them out ("states that …"). */
  marks?: { names: readonly string[]; label: string }
  /** Countries to mark, by their names in the border maps, and what marks them out ("countries where …"). */
  countries?: { names: readonly string[]; label: string }
  /** False where no land is won, though the borders are redrawn. */
  wins?: false
}

/** Outlines of today's regions, where the borders show a country as one (public/data/stories/). */
export type RegionSet = 'us-states' | 'japan'

export interface Story {
  id: string
  title: string
  /** The years it covers, as its card in the Stories menu gives them. */
  dates: string
  /** What it tells, in a sentence. */
  blurb: string
  /** The polities whose growth the story follows: land they gain in a step is lit up. */
  follows?: readonly string[]
  /** What each kind of place is called in the card's key; kinds may share a name. */
  key: Readonly<Partial<Record<PlaceKind, string>>>
  /** Outbreaks, settlements and routes of earlier steps stay on the map, as smaller dots and lines: what those mean. */
  lingers?: string
  /** What a circle's size stands for, where places give `people`. */
  peopleNote?: string
  /** Draws the outlines of the US states, with their names, or of Japan's prefectures. */
  regions?: RegionSet
  /** Whose way the line on the map shows, and how sure it is; for stories with ways. */
  routeNote?: string
  /** Where the last step sends those who want to look round for themselves. */
  explore: { name: string; lat: number; lon: number; zoom: number; when: number; label: string }
  places: Readonly<Record<string, StoryPlace>>
  steps: readonly StoryStep[]
}
