import { describe, expect, it } from 'vitest'
import { contrast, over, parseColor } from './color'
import { importTheme, parseJsonc, readThemeFile } from './importTheme'
import { COLOR_TOKENS, DARK_THEME, LIGHT_THEME, type ColorToken, type Theme } from './themes'

const read = (theme: object, fileName = 'theme.json') =>
  importTheme(JSON.stringify(theme), fileName)

/** The least contrast any text has where it is shown, and any shape where it is drawn. */
function leastContrast(theme: Theme) {
  const color = (token: ColorToken) => parseColor(theme.colors[token])!
  const background = color('background')
  const panel = over(color('panel.background'), background)
  const pages = [background, panel, over(color('surface.background'), panel)]
  const least = (tokens: ColorToken[], on = pages) =>
    Math.min(...tokens.flatMap((t) => on.map((page) => contrast(color(t), page))))
  const controls = [
    color('button.background'),
    color('button.hoverBackground'),
    color('input.background'),
    color('list.hoverBackground'),
  ]
  return {
    text: Math.min(
      least(['descriptionForeground', 'accent', 'textLink.foreground', 'errorForeground']),
      least(['foreground'], [...pages, ...controls]),
    ),
    shapes: least(['checkbox.border', 'chart.series1', 'chart.series2']),
  }
}

describe('a VS Code theme', () => {
  it('keeps its own backgrounds, text, links and errors', () => {
    const theme = read({
      name: 'Harbour',
      type: 'dark',
      colors: {
        'editor.background': '#0d1117',
        'sideBar.background': '#010409',
        foreground: '#e6edf3',
        'textLink.foreground': '#58a6ff',
        errorForeground: '#f85149',
        'sideBar.border': '#30363d',
      },
    })
    expect(theme).toMatchObject({ id: 'imported:Harbour', name: 'Harbour', type: 'dark' })
    expect(theme.colors).toMatchObject({
      background: 'rgb(13, 17, 23)',
      'panel.background': 'rgb(1, 4, 9)',
      'panel.border': 'rgb(48, 54, 61)',
      foreground: 'rgb(230, 237, 243)',
      accent: 'rgb(88, 166, 255)',
      'textLink.foreground': 'rgb(88, 166, 255)',
      errorForeground: 'rgb(248, 81, 73)',
      'map.marker': DARK_THEME.colors['map.marker'],
    })
    expect(Object.keys(theme.colors).sort()).toEqual(Object.keys(COLOR_TOKENS).sort())
  })

  it('needs neither a name nor a type: the file and the background say them', () => {
    const colors = { 'editor.background': '#FDF6E3' }
    expect(read({ colors }, 'tomorrow-night-color-theme.json').name).toBe('Tomorrow night')
    expect(read({ colors }).type).toBe('light')
    // As for hcLight, which isn't one of PhiloTerra's types.
    expect(read({ type: 'hcDark', colors: { 'editor.background': '#000' } }).type).toBe('dark')
  })

  it('can be read whatever its colours', () => {
    const pages = ['#000000', '#002b36', '#390000', '#5a5a5a', '#8a8a8a', '#d8d8d8', '#ffffff']
    const inks = ['#000000', '#657b83', '#ff0000', '#ffff00', '#ffffff', '#ffffff30']
    for (const page of pages) {
      for (const ink of inks) {
        const theme = read({
          colors: {
            'editor.background': page,
            'sideBar.background': ink,
            'input.background': ink,
            'list.hoverBackground': ink,
            foreground: ink,
            descriptionForeground: ink,
            'textLink.foreground': ink,
            errorForeground: ink,
          },
        })
        const { text, shapes } = leastContrast(theme)
        expect(text, `${ink} on ${page}`).toBeGreaterThanOrEqual(4.5)
        expect(shapes, `${ink} on ${page}`).toBeGreaterThanOrEqual(3)
      }
    }
  })

  it('may leave values blank, as some do', () => {
    const colors = {
      'editor.background': '#263238',
      foreground: '',
      'editor.foreground': '#eeffff',
    }
    expect(read({ colors }).colors.foreground).toBe('rgb(238, 255, 255)')
  })

  it('has to have its colours in the file itself', () => {
    const tokens = { name: 'Dark+', include: './dark_vs.json', tokenColors: [] }
    expect(() => read(tokens)).toThrow(/\.\/dark_vs\.json.*Generate Color Theme/)
    // One that builds on another file but sets its own colours is enough.
    const colors = { 'editor.background': '#1F1F1F' }
    expect(read({ ...tokens, colors }).colors.background).toBe('rgb(31, 31, 31)')
  })
})

describe('a theme written for PhiloTerra', () => {
  it('is taken as it is', () => {
    const colors = { background: '#fdf6e3', foreground: '#657b83', accent: '#b58900' }
    const theme = read({ name: 'Sand', type: 'light', colors })
    expect(theme.colors).toEqual({ ...LIGHT_THEME.colors, ...colors })
  })

  it('is refused with the reason if it is wrong or can’t be read', () => {
    const colors = { background: '#111111', foreground: '#222222' }
    expect(() => read({ name: 'Murk', type: 'dark', colors })).toThrow(/too faint.* 1\.\d:1/)
    expect(() => read({ name: 'Murk', colors })).toThrow(/“type”/)
    expect(() => read({ type: 'dark', colors: { background: 'black' } })).toThrow(/“background”/)
  })
})

describe('a theme that would hide the app’s text', () => {
  const dark = { background: '#101010' }
  const refused = (colors: object, why: RegExp) =>
    expect(() => read({ name: 'Midnight', type: 'dark', colors: { ...dark, ...colors } })).toThrow(
      why,
    )

  it('is refused if its background is see-through, whatever its text', () => {
    const clear = 'rgba(0,0,0,0)'
    refused({ background: clear, 'panel.background': clear, foreground: '#000' }, /see-through/)
  })

  it('is refused if a see-through panel lets the map hide the text', () => {
    refused({ 'panel.background': 'rgba(0,0,0,0.1)', foreground: '#fff' }, /too faint/)
  })

  it('is refused for text lost on its controls, muted text, links or errors', () => {
    refused({ 'button.background': DARK_THEME.colors.foreground }, /’s text is too faint/)
    refused({ 'input.background': DARK_THEME.colors.foreground }, /’s text is too faint/)
    refused({ descriptionForeground: '#111' }, /muted text/)
    refused({ 'textLink.foreground': '#111' }, /link text/)
    refused({ errorForeground: '#111' }, /error text/)
    refused({ accent: '#111' }, /“accent”/)
  })

  it('can’t pass with a colour the browser would refuse', () => {
    refused({ foreground: 'rgb(\u00a0255,255,255)' }, /“foreground” has to be a colour/)
  })

  it('leaves the built-in themes alone', () => {
    for (const { type, colors } of [DARK_THEME, LIGHT_THEME])
      expect(read({ name: 'Copy', type, colors }).colors).toEqual(colors)
  })
})

describe('a theme file', () => {
  it('may have comments and trailing commas', () => {
    const text = `{
      // "Dark Modern", /* generated */
      "$schema": "vscode://schemas/color-theme",
      "colors": { /* the
        editor */ "editor.background": "#1F1F1F", //"foreground": "#fff",
      },
    }`
    expect(parseJsonc(text)).toEqual({
      $schema: 'vscode://schemas/color-theme',
      colors: { 'editor.background': '#1F1F1F' },
    })
    expect(parseJsonc('{ "a": "\\"// not a comment,}" }')).toEqual({ a: '"// not a comment,}' })
  })

  it('that is something else is refused', async () => {
    expect(() => importTheme('<!DOCTYPE html>', 'page.html')).toThrow(/isn’t JSON/)
    for (const json of ['null', '[]', '7', '{ "name": "philoterra", "type": "module" }']) {
      expect(() => importTheme(json, 'package.json')).toThrow(/no theme colours/)
    }
    const big = new File([new Uint8Array(2_000_001)], 'video.json')
    await expect(readThemeFile(big)).rejects.toThrow(/too big/)
  })
})
