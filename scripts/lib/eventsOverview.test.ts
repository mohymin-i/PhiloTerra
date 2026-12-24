import { expect, it } from 'vitest'
import { overviewEvents, type EventRow } from './eventsOverview.ts'

const NOW = 2026
let id = 0
const event = (date: EventRow[2], sitelinks: number, lat = 48, lon = 2): EventRow => [
  ++id,
  `Event ${id}`,
  date,
  0,
  lat,
  lon,
  sitelinks,
]
const crowd = (date: number) => Array.from({ length: 30 }, (_, i) => event(date, 40 - i))

it('keeps the best known of a crowded area and time', () => {
  const rows = crowd(1944)
  expect(overviewEvents(rows.toReversed(), NOW)).toEqual(rows.slice(0, 20))
})

it('keeps lesser-known events where or when little else happened', () => {
  const elsewhere = event(1944, 8, -20, 130)
  const earlier = event([701, 800], 8)
  const kept = overviewEvents([...crowd(1944), elsewhere, earlier], NOW)
  expect(kept).toContain(elsewhere)
  expect(kept).toContain(earlier)
})

it('keeps every famous event, however crowded', () => {
  const famous = Array.from({ length: 30 }, () => event(1944, 50))
  expect(overviewEvents(famous, NOW)).toHaveLength(30)
})

it('counts as crowded what a wide date overlaps', () => {
  const vague = event([1901, 2000], 8)
  expect(overviewEvents([...crowd(1944), vague], NOW)).not.toContain(vague)
})
