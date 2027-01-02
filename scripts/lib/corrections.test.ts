import type { Polygon } from 'geojson'
import { describe, expect, it } from 'vitest'
import { gregorianYear } from '../../src/time/time.ts'
import type { Group, Row } from './cliopatria.ts'
import { correct, startOf, type Corrections, type Stray, type When } from './corrections.ts'

const square = (x: number): Polygon => ({
  type: 'Polygon',
  coordinates: [[[x, 0], [x + 1, 0], [x + 1, 1], [x, 1], [x, 0]]],
}) // prettier-ignore

const row = (name: string, from: number, until: number, x = 0, groups: string[] = []): Row => ({
  name,
  from,
  until,
  wiki: `About ${name}`,
  groups,
  geometry: square(x),
})

const none: Corrections = {
  strays: [],
  trims: [],
  renames: [],
  successions: [],
  beginnings: [],
  holds: [],
  leagues: [],
  added: {},
  respelled: {},
}

const fix = (rows: Row[], corrections: Partial<Corrections>, groups: Group[] = []) =>
  correct({ rows, groups }, { ...none, ...corrections })

/** "name from–until" of each record, corrections laid on top marked with +. */
const spans = (rows: Row[]) =>
  rows.map((r) => `${r.over ? '+' : ''}${r.name} ${r.from}–${r.until}`).sort()

describe('corrections of Cliopatria', () => {
  it('starts a date at 00:00 UTC, as the app works it out', () => {
    for (const [y, m, d] of [[1945, 5, 8], [1904, 2, 29], [1582, 10, 15], [2000, 12, 31]]) {
      const when = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` as When
      const exact = gregorianYear(y, m, d, 0)
      expect(startOf(when)).toBeLessThanOrEqual(exact)
      expect(exact - startOf(when)).toBeLessThan(1.1e-5)
    } // prettier-ignore
    expect(startOf(-43)).toBe(-43)
    expect(() => startOf('1945-02-30')).toThrow('No such day')
  })

  it('gives records another name for a while, or only some of their land', () => {
    const { rows } = fix([row('A', 0, 10), row('B', 0, 10, 5)], {
      renames: [{ name: 'A', to: 'B', from: 2, until: 4 }],
    })
    expect(spans(rows)).toEqual(['A 0–2', 'A 4–10', 'B 0–10', 'B 2–4'])
    expect(rows.find((r) => r.from === 2)!.wiki).toBe('About B')
    const outside: Partial<Corrections> = {
      renames: [{ name: 'A', to: 'B', from: 2, until: 4, within: [5, 0, 9, 1] }],
    }
    expect(() => fix([row('A', 0, 10), row('B', 0, 10)], outside)).toThrow('no record to call B')
  })

  it('keeps only part of a record drawn too wide, for a while', () => {
    const trims = [{ name: 'A', from: 2, until: 4, only: [['B', 1]] as const }]
    const { rows } = fix([row('A', 0, 10), row('B', 0, 10, 5)], { trims })
    expect(spans(rows)).toEqual(['A 0–2', 'A 2–4', 'A 4–10', 'B 0–10'])
    expect(rows.filter((r) => r.only).map((r) => r.from)).toEqual([2])
    const gone = fix([row('A', 0, 10)], { trims: [{ ...trims[0], only: null }] })
    expect(spans(gone.rows)).toEqual(['A 0–2', 'A 4–10'])
    const missing = [{ ...trims[0], name: 'C' }]
    expect(() => fix([row('B', 0, 10)], { trims: missing })).toThrow('no record to trim')
  })

  it('gives stray pieces of a record back to the polity round them', () => {
    // A's land at 0–1°, and a square of a tenth of a degree in a hole in B's, at 5°.
    const bit = (x: number) => [
      [
        [x, 0.5],
        [x + 0.1, 0.5],
        [x + 0.1, 0.6],
        [x, 0.6],
        [x, 0.5],
      ],
    ]
    const scattered = (x: number): Row => ({
      ...row('A', 0, 10),
      geometry: { type: 'MultiPolygon', coordinates: [square(0).coordinates, bit(x)] },
    })
    const b: Row = {
      ...row('B', 0, 3),
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [4, 0],
            [7, 0],
            [7, 1],
            [4, 1],
            [4, 0],
          ],
          bit(5)[0],
        ],
      },
    }
    const strays: Stray[] = [{ name: 'A', from: 2, until: 6, within: [3, 0, 9, 1] }]
    // B runs out at 3: from then on, nothing is near enough.
    expect(() => fix([scattered(5), b], { strays })).toThrow('nothing near')
    const { rows } = fix([scattered(5), { ...b, until: 10 }], { strays })
    // B's record takes the piece in, for those years.
    const pieces = (r: Row) =>
      r.geometry.type === 'MultiPolygon' ? r.geometry.coordinates.length : 1
    expect(rows.map((r) => `${r.name} ${r.from}–${r.until}: ${pieces(r)}`)).toEqual(
      ['A 0–2: 2', 'A 2–6: 1', 'A 6–10: 2', 'B 0–2: 1', 'B 2–6: 2', 'B 6–10: 1'], // prettier-ignore
    )
    // Nearer the record's own land than any other polity's: it stays.
    const close = fix([scattered(1.05), { ...b, until: 10 }], {
      strays: [{ name: 'A', from: 2, until: 6, within: [1.02, 0, 2, 1] }],
    })
    expect(spans(close.rows)).toEqual(['A 0–2', 'A 2–6', 'A 6–10', 'B 0–10'])
    expect(() =>
      fix([scattered(5)], { strays: [{ name: 'A', from: 2, until: 4, within: [20, 0, 30, 1] }] }),
    ).toThrow('no stray land')
  })

  it('moves a succession to its date, earlier or later', () => {
    const rows = [row('Kingdom', 0, 10), row('Republic', 10, 20)]
    expect(spans(fix(rows, { successions: [['Kingdom', 'Republic', 7]] }).rows)).toEqual(
      ['Kingdom 0–7', 'Republic 10–20', 'Republic 7–10'], // prettier-ignore
    )
    expect(spans(fix(rows, { successions: [['Kingdom', 'Republic', 12]] }).rows)).toEqual(
      ['Kingdom 0–10', 'Kingdom 10–12', 'Republic 12–20'], // prettier-ignore
    )
    expect(() => fix(rows, { successions: [['Kingdom', 'Republic', 200]] })).toThrow(
      'no such change',
    )
  })

  it('lays a shape over other years, cut to where it applies', () => {
    const { rows } = fix([row('A', 0, 10), row('B', 10, 20)], {
      holds: [{ shape: [['A', 5]], from: 10, until: 12, only: [['B', 11]] }],
    })
    expect(spans(rows)).toEqual(['+A 10–12', 'A 0–10', 'B 10–20'])
    expect(rows.find((r) => r.over)!.only?.coordinates).toHaveLength(1)
  })

  it('starts a state on its date rather than its next sampled year', () => {
    const { rows } = fix([row('Empire', 0, 20), row('New', 10, 20)], { beginnings: [['New', 8]] })
    expect(spans(rows)).toEqual(['+New 8–10', 'Empire 0–20', 'New 10–20'])
  })

  it('ties the members of a league together while it lasted', () => {
    const tie = 'Member of the League'
    const { groups } = fix([row('A', 0, 10)], {
      leagues: [{ tie, from: 3, until: 5, members: ['A'] }],
    })
    expect(groups).toMatchObject([{ name: tie, from: 3, until: 5, members: ['A'] }])
  })

  it('refuses a name that neither Cliopatria nor the corrections describe', () => {
    const renames = [{ name: 'A', to: 'Nowhere', from: 2, until: 4 }]
    expect(() => fix([row('A', 0, 10)], { renames })).toThrow('not in Cliopatria')
    const { rows } = fix([row('A', 0, 10)], { renames, added: { Nowhere: { wiki: 'Utopia' } } })
    expect(rows.find((r) => r.name === 'Nowhere')?.wiki).toBe('Utopia')
  })
})
