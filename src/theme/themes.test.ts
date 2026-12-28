import { describe, expect, it } from 'vitest'
import { contrast, mix, over, parseColor } from './color'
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

  it('keep text readable on the panels, whatever part of the map shows through', () => {
    for (const { id, colors } of BUILT_IN_THEMES) {
      const color = (token: keyof typeof colors) => parseColor(colors[token])!
      const [text, muted] = [color('foreground'), color('descriptionForeground')]
      const read = {
        text,
        muted,
        link: color('textLink.foreground'),
        // As index.css mixes them for the date and for segments not chosen.
        date: mix(color('accent'), text, 0.25),
      }
      for (const map of ['#ffffff', '#000000']) {
        const panel = over(color('panel.background'), parseColor(map)!)
        for (const [name, ink] of Object.entries(read)) {
          expect(contrast(ink, panel), `${id} ${name} over ${map}`).toBeGreaterThanOrEqual(4.5)
        }
        const segment = over(color('surface.background'), panel)
        expect(contrast(mix(muted, text, 0.5), segment), `${id} segment`).toBeGreaterThan(4.5)
      }
      // Hints in the fields.
      expect(contrast(muted, color('input.background')), id).toBeGreaterThanOrEqual(4.5)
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
