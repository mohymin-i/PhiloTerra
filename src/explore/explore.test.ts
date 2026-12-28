import { describe, expect, it } from 'vitest'
import { DESTINATIONS, destinationTarget, HIGHLIGHTS } from './destinations'
import { addBookmark, removeBookmark } from './bookmarks'
import { LAYERS } from '../layers/registry'
import { formatYear, gregorianYear, yearToDate } from '../time/time'
import { layerSupports } from '../layers/types'

describe('curated destinations', () => {
  it('are each in one group of the Explore menu', () => {
    const grouped = HIGHLIGHTS.flatMap((g) => g.destinations.map((d) => d.id))
    expect(grouped.toSorted()).toEqual(DESTINATIONS.map((d) => d.id).toSorted())
    expect(HIGHLIGHTS.every((g) => g.destinations.length > 0)).toBe(true)
  })

  it('computes dates, including BCE', () => {
    expect(formatYear(gregorianYear(-43, 3, 15))).toBe('44 BCE')
    expect(yearToDate(gregorianYear(1969, 7, 16, 13, 32))!.toISOString()).toBe(
      '1969-07-16T13:32:00.000Z',
    )
  })

  it('give Gregorian dates, converting those historians give in the Julian calendar', () => {
    const date = (id: string) => {
      const when = DESTINATIONS.find((d) => d.id === id)!.when as number
      return yearToDate(when)!.toISOString().split('T')[0]
    }
    expect(date('ides-of-march')).toBe('-000043-03-13')
    expect(date('constantinople')).toBe('1453-06-07')
    expect(date('apollo-11')).toBe('1969-07-16')
  })

  it('open at the year their blurbs give (astronomical years are one off before 1 CE)', () => {
    const year = (id: string) => formatYear(DESTINATIONS.find((d) => d.id === id)!.when as number)
    expect(year('doggerland')).toBe('8000 BCE')
    expect(year('giza')).toBe('2560 BCE')
    expect(year('parthenon')).toBe('432 BCE')
  })

  it('only use real layers, available at their moment', () => {
    const ids = new Set(LAYERS.map((l) => l.id))
    for (const d of DESTINATIONS) {
      const t = destinationTarget(d)
      for (const id of d.layers) {
        expect(ids.has(id), `${d.id}: unknown layer ${id}`).toBe(true)
        const layer = LAYERS.find((l) => l.id === id)!
        expect(layerSupports(layer, t.year!), `${d.id}: ${id} unavailable`).toBe(true)
      }
    }
  })

  it('have unique ids', () => {
    expect(new Set(DESTINATIONS.map((d) => d.id)).size).toBe(DESTINATIONS.length)
  })
})

describe('bookmarks', () => {
  it('adds newest first, replaces duplicates and removes', () => {
    let list = addBookmark([], 'Rome', '#a', 1)
    list = addBookmark(list, 'Paris', '#b', 2)
    list = addBookmark(list, 'Rome again', '#a', 3)
    expect(list.map((b) => b.name)).toEqual(['Rome again', 'Paris'])
    expect(removeBookmark(list, list[1].id).map((b) => b.name)).toEqual(['Rome again'])
  })
})
