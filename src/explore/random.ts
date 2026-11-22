/**
 * "Surprise me": a random notable event from the self-hosted history
 * dataset (no API calls), mixed with the curated highlights.
 */
import { DAY, fetchJson } from '../lib/fetcher'
import { parseEvent, type HistoryEvent } from '../data/history'
import type { Target } from '../state/store'
import { DESTINATIONS, destinationTarget } from './destinations'

function dataUrl(path: string) {
  return new URL(`${import.meta.env.BASE_URL}data/history/${path}`, window.location.href).href
}

type EventRow = Parameters<typeof parseEvent>[0]

/** A notable event (among the top of a random tile), since 3000 BCE. */
export async function randomEvent(random = Math.random): Promise<HistoryEvent | null> {
  const keys = await fetchJson<string[]>(dataUrl('events/index.json'), { ttlMs: DAY })
  for (let attempt = 0; attempt < 5 && keys.length; attempt++) {
    const key = keys[Math.floor(random() * keys.length)]
    const rows = await fetchJson<EventRow[]>(dataUrl(`events/${key}.json`), { ttlMs: 30 * DAY })
    // Tiles are sorted by notability; pick among the best-known.
    const candidates = rows
      .slice(0, 25)
      .map(parseEvent)
      .filter((e) => e.year >= -3000)
    if (candidates.length) return candidates[Math.floor(random() * candidates.length)]
  }
  return null
}

export function eventTarget(e: HistoryEvent): Target {
  return {
    view: { lat: e.lat, lon: e.lon, zoom: 9 },
    place: { lat: e.lat, lon: e.lon },
    year: e.year + 0.5,
    timeMode: 'historical',
    activeLayers: ['events', 'people', 'borders', 'wikipedia', 'weather'],
  }
}

/** Half the time a curated highlight, half the time a random event. */
export async function surprise(random = Math.random): Promise<{ target: Target; title: string }> {
  if (random() < 0.5) {
    const e = await randomEvent(random).catch(() => null)
    if (e) return { target: eventTarget(e), title: e.name }
  }
  const d = DESTINATIONS[Math.floor(random() * DESTINATIONS.length)]
  return { target: destinationTarget(d), title: d.title }
}
