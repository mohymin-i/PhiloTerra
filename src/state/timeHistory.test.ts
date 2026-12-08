import { describe, expect, it } from 'vitest'
import { HISTORY_LIMIT, record, redo, startHistory, undo } from './timeHistory'

describe('time history', () => {
  it('goes back and forward through the moments rested on', () => {
    let h = record(record(startHistory(2026), 1969), 1492)
    h = undo(h, 1492)!
    expect(h.present).toBe(1969)
    h = undo(h, 1969)!
    expect(h.present).toBe(2026)
    expect(undo(h, 2026)).toBeNull()
    h = redo(h, 2026)!
    expect(h.present).toBe(1969)
    h = redo(h, 1969)!
    expect(h.present).toBe(1492)
    expect(redo(h, 1492)).toBeNull()
  })

  it("doesn't count resting again on the same moment", () => {
    const h = record(record(startHistory(1969), 1969), 1969)
    expect(h.past).toEqual([])
    expect(undo(h, 1969)).toBeNull()
  })

  it('drops what was undone once the timeline moves somewhere new', () => {
    let h = record(startHistory(2026), 1969)
    h = undo(h, 1969)!
    h = record(h, 800)
    expect(h.future).toEqual([])
    expect(redo(h, 800)).toBeNull()
    expect(undo(h, 800)!.present).toBe(2026)
  })

  it('keeps a move not yet recorded (mid-drag) to redo', () => {
    const h = record(startHistory(2026), 1969)
    // The slider is at 1500 but hasn't rested there yet.
    const back = undo(h, 1500)!
    expect(back.present).toBe(1969)
    expect(redo(back, 1969)!.present).toBe(1500)
  })

  it("won't redo once the timeline has moved since the undo", () => {
    const h = undo(record(startHistory(2026), 1969), 1969)!
    expect(redo(h, 1700)).toBeNull()
  })

  it('undoes into deep time and back, as the mode follows the year', () => {
    const deep = -66_000_000
    const h = undo(record(startHistory(deep), 2026), 2026)!
    expect(h.present).toBe(deep)
    expect(redo(h, deep)!.present).toBe(2026)
  })

  it(`keeps the last ${HISTORY_LIMIT} moments`, () => {
    let h = startHistory(0)
    for (let y = 1; y <= HISTORY_LIMIT + 50; y++) h = record(h, y)
    expect(h.past).toHaveLength(HISTORY_LIMIT)
    let steps = 0
    for (let back = undo(h, h.present); back; back = undo(back, back.present)) {
      h = back
      steps++
    }
    expect(steps).toBe(HISTORY_LIMIT)
    expect(h.present).toBe(50)
  })
})
