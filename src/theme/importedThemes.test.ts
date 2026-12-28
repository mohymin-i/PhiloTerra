import { beforeEach, describe, expect, it, vi } from 'vitest'
import { loadThemes, saveThemes, withTheme } from './importedThemes'
import { DARK_THEME, type Theme } from './themes'

const saved = new Map<string, string>()
const harbour: Theme = { ...DARK_THEME, id: 'imported:Harbour', name: 'Harbour' }

describe('imported themes', () => {
  beforeEach(() => {
    saved.clear()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => saved.get(key) ?? null,
      setItem: (key: string, value: string) => void saved.set(key, value),
    })
    return () => {
      vi.unstubAllGlobals()
    }
  })

  it('are kept on the device', () => {
    expect(loadThemes()).toEqual([])
    expect(saveThemes([harbour])).toBe(true)
    expect(loadThemes()).toEqual([harbour])
  })

  it('get the colours of tokens added since they were saved', () => {
    const { accent: _, ...colors } = harbour.colors
    saveThemes([{ ...harbour, colors } as Theme])
    expect(loadThemes()).toEqual([harbour])
  })

  it('leave out one that can’t be read, and say so', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    saveThemes([harbour, { id: 'imported:Broken' } as Theme])
    expect(loadThemes()).toEqual([harbour])
    expect(warn).toHaveBeenCalledOnce()
    warn.mockRestore()
  })

  it('leave out one saved before its text was found to be unreadable', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const colors = { ...harbour.colors, background: 'rgba(0, 0, 0, 0)', foreground: '#000' }
    saveThemes([{ ...harbour, colors }])
    expect(loadThemes()).toEqual([])
    expect(warn).toHaveBeenCalledOnce()
    warn.mockRestore()
  })

  it('replace the one of the same name', () => {
    const edited = { ...harbour, type: 'light' } as Theme
    const other = { ...harbour, id: 'imported:Other' }
    expect(withTheme([harbour, other], edited)).toEqual([edited, other])
    expect(withTheme([harbour], other)).toEqual([harbour, other])
  })
})
