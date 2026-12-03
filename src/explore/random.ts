/**
 * "Surprise me": a random notable event from the self-hosted history
 * dataset (no API calls), mixed with the curated highlights.
 */
import { eventTile, eventTileKeys, type HistoryEvent } from '../data/history'
import type { Target } from '../state/store'
import { DESTINATIONS, destinationTarget } from './destinations'

/**
 * Eclipses are placed at their point of greatest eclipse, usually open ocean
 * or Antarctic ice: a blank map with nothing nearby, not a place to visit.
 */
const isEclipse = (e: HistoryEvent) => /^(solar|lunar) eclipse\b/i.test(e.name)

/** A notable event (among the top of a random tile) since 3000 BCE, or null if none turned up. */
export async function randomEvent(random = Math.random): Promise<HistoryEvent | null> {
  const keys = await eventTileKeys()
  for (let attempt = 0; attempt < 5 && keys.length; attempt++) {
    const events = await eventTile(keys[Math.floor(random() * keys.length)])
    // Tiles are sorted by notability; pick among the best-known.
    const candidates = events.slice(0, 25).filter((e) => e.date.from >= -3000 && !isEclipse(e))
    if (candidates.length) return candidates[Math.floor(random() * candidates.length)]
  }
  return null
}

/** The middle of the time an event may have happened in, or of its year. */
const midYear = ({ date }: HistoryEvent) => (date.from + date.to + 1) / 2

export function eventTarget(e: HistoryEvent): Target {
  return {
    view: { lat: e.lat, lon: e.lon, zoom: 9 },
    place: { lat: e.lat, lon: e.lon },
    year: midYear(e),
    timeMode: 'historical',
    activeLayers: ['events', 'people', 'borders', 'wikipedia', 'weather'],
  }
}

/**
 * Half the time a curated highlight, half the time a random event (or a
 * highlight if five random tiles had nothing suitable). A failed load is an
 * error for the caller to report, not a reason to quietly pick a highlight.
 */
export async function surprise(random = Math.random): Promise<{ target: Target; title: string }> {
  if (random() < 0.5) {
    const e = await randomEvent(random)
    if (e) return { target: eventTarget(e), title: e.name }
  }
  const d = DESTINATIONS[Math.floor(random() * DESTINATIONS.length)]
  return { target: destinationTarget(d), title: d.title }
}
