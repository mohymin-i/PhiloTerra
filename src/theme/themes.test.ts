import { describe, expect, it } from 'vitest'
import {
  BUILT_IN_THEMES,
  COLOR_TOKENS,
  DARK_THEME,
  LIGHT_THEME,
  SYSTEM_THEME_ID,
  parseTheme,
  resolveTheme,
} from './themes'

describe('themes', () => {
  it('give every built-in theme a colour for every token', () => {
    for (const theme of BUILT_IN_THEMES) {
      expect(Object.keys(theme.colors).sort()).toEqual(Object.keys(COLOR_TOKENS).sort())
    }
  })

  it('resolve a choice, following the device for "system" or an unknown theme', () => {
    expect(resolveTheme('light', false)).toBe(LIGHT_THEME)
    expect(resolveTheme('dark', true)).toBe(DARK_THEME)
    expect(resolveTheme(SYSTEM_THEME_ID, true)).toBe(LIGHT_THEME)
    expect(resolveTheme(SYSTEM_THEME_ID, false)).toBe(DARK_THEME)
    expect(resolveTheme('a-theme-since-removed', true)).toBe(LIGHT_THEME)
  })

  it('read a theme in PhiloTerra’s tokens, filling in what it leaves out', () => {
    const theme = parseTheme(
      {
        name: ' Solarized ',
        type: 'light',
        colors: {
          accent: '#b58900',
          'panel.background': 'rgba(253, 246, 227, 0.9)',
          'editor.background': '#fdf6e3', // a VS Code token PhiloTerra doesn't have
        },
      },
      'custom-1',
    )
    expect(theme).toMatchObject({ id: 'custom-1', name: 'Solarized', type: 'light' })
    expect(theme.colors.accent).toBe('#b58900')
    expect(theme.colors['panel.background']).toBe('rgba(253, 246, 227, 0.9)')
    expect(theme.colors.foreground).toBe(LIGHT_THEME.colors.foreground)
    expect(theme.colors).not.toHaveProperty('editor.background')
  })

  it('refuse JSON that is not a theme', () => {
    expect(() => parseTheme(null, 'x')).toThrow()
    expect(() => parseTheme({ type: 'dark' }, 'x')).toThrow(/name/)
    expect(() => parseTheme({ name: 'Neon', type: 'neon' }, 'x')).toThrow(/type/)
  })

  it('refuse a colour that isn’t one rather than use another', () => {
    for (const foreground of ['url(https://example.com/x)', '#12345', 'rgb(1, 2)', '', null, 7]) {
      const theme = { name: 'Broken', type: 'dark', colors: { foreground } }
      expect(() => parseTheme(theme, 'x')).toThrow(/“foreground” has to be a colour/)
    }
  })
})
