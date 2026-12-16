import { describe, expect, it } from 'vitest'
import { historyCommand } from './useTimeHistory'

const press = (key: string, mods: Partial<Record<'meta' | 'ctrl' | 'shift' | 'alt', boolean>>) =>
  historyCommand({
    key,
    metaKey: !!mods.meta,
    ctrlKey: !!mods.ctrl,
    shiftKey: !!mods.shift,
    altKey: !!mods.alt,
  })

describe('undo and redo keys', () => {
  it('reads ⌘Z and ⇧⌘Z, and Ctrl+Z, Ctrl+Shift+Z and Ctrl+Y', () => {
    expect(press('z', { meta: true })).toBe('undo')
    // With Shift held, browsers report the key as a capital.
    expect(press('Z', { meta: true, shift: true })).toBe('redo')
    expect(press('z', { ctrl: true })).toBe('undo')
    expect(press('Z', { ctrl: true, shift: true })).toBe('redo')
    expect(press('y', { ctrl: true })).toBe('redo')
  })

  it('leaves other keys alone', () => {
    expect(press('z', {})).toBeNull()
    expect(press('Z', { shift: true })).toBeNull()
    // ⌥⌘Z and ⌘Y belong to the browser or the system.
    expect(press('z', { meta: true, alt: true })).toBeNull()
    expect(press('y', { meta: true })).toBeNull()
    expect(press('x', { meta: true })).toBeNull()
  })
})
