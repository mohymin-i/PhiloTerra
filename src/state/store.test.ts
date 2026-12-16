import { beforeEach, describe, expect, it } from 'vitest'
import { useAppStore } from './store'
import { startHistory } from './timeHistory'

beforeEach(() => {
  useAppStore.setState({ year: 2026, timeHistory: startHistory(2026) })
})

describe('undoing moves on the timeline', () => {
  it('moves the year back and forward', () => {
    const s = useAppStore.getState()
    s.setYear(1969)
    s.recordTime(1969)
    expect(s.undoTime()).toBe(true)
    expect(useAppStore.getState().year).toBe(2026)
    expect(s.redoTime()).toBe(true)
    expect(useAppStore.getState().year).toBe(1969)
  })

  it('undoes a jump that has not come to rest yet', () => {
    const s = useAppStore.getState()
    s.goTo({ view: useAppStore.getState().view, year: 1066 })
    expect(s.undoTime()).toBe(true)
    expect(useAppStore.getState().year).toBe(2026)
    expect(s.redoTime()).toBe(true)
    expect(useAppStore.getState().year).toBe(1066)
  })

  it('reports when there is nothing to undo or redo, leaving the year be', () => {
    const s = useAppStore.getState()
    expect(s.undoTime()).toBe(false)
    expect(s.redoTime()).toBe(false)
    expect(useAppStore.getState().year).toBe(2026)
  })
})
