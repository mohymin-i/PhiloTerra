/** A story: a series of events told as steps on the globe, each with its moment, view and text. */

export type PlaceKind = 'battle' | 'siege' | 'city' | 'event'

/** Somewhere a step names on the map; a tap shows its note. */
export interface StoryPlace {
  /** The name at the time. */
  name: string
  kind: PlaceKind
  lat: number
  lon: number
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

/** A stop on the way, [latitude, longitude]. */
export type Stop = readonly [lat: number, lon: number]

/** West, south, east, north, in degrees. */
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
  /** False where no land is won, though the borders are redrawn. */
  wins?: false
}

export interface Story {
  id: string
  title: string
  blurb: string
  /** The polities whose growth the story follows: land they gain in a step is lit up. */
  follows: readonly string[]
  /** Whose way the line on the map shows, and how sure it is. */
  routeNote: string
  /** Where the last step sends those who want to look round for themselves. */
  explore: { name: string; lat: number; lon: number; zoom: number; when: number; label: string }
  places: Readonly<Record<string, StoryPlace>>
  steps: readonly StoryStep[]
}
