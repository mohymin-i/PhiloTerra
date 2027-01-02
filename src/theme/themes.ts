/**
 * Colour themes, shaped like VS Code's: a name, whether the theme is light or
 * dark, and colours by token name ("panel.background", "textLink.foreground").
 * The CSS reads each token as a custom property (COLOR_TOKENS), so a theme is
 * only values: one a user imports (importTheme.ts) works just like the
 * built-in ones. The map's own style and the planetarium's night sky keep
 * their colours in every theme.
 *
 * The built-in themes mix VS Code and Wikipedia: the app's chrome (menus,
 * buttons, focus, the time slider) takes VS Code's Dark Modern and Light
 * Modern colours and blue accent, and the place panel Wikipedia's link blue,
 * grey rules and boxes (Vector 2022 and Codex, night mode for Dark). The
 * panels' backgrounds are a little see-through, for the frosted glass in
 * index.css, which also has the shapes and the serif of the place's name.
 */
import { parseColor } from './color'

/** Theme tokens and the CSS custom properties that carry them (defaults in index.css). */
export const COLOR_TOKENS = {
  background: '--bg',
  foreground: '--text',
  descriptionForeground: '--muted',
  'panel.background': '--panel',
  'panel.border': '--panel-border',
  accent: '--accent',
  'accent.background': '--accent-soft',
  'button.background': '--button-bg',
  'button.hoverBackground': '--button-hover',
  'input.background': '--input-bg',
  'checkbox.border': '--checkbox-border',
  'list.hoverBackground': '--hover',
  'surface.background': '--surface',
  divider: '--divider',
  'textLink.foreground': '--link',
  errorForeground: '--error',
  'error.background': '--error-soft',
  'slider.track': '--track',
  'scrollbar.thumb': '--scrollbar',
  'widget.shadow': '--shadow',
  'chart.grid': '--chart-grid',
  'chart.axis': '--chart-axis',
  'chart.series1': '--series-1',
  'chart.series2': '--series-2',
  'map.marker': '--marker',
} as const

export type ColorToken = keyof typeof COLOR_TOKENS

export interface Theme {
  id: string
  name: string
  /** Light or dark: picks the browser's own colours (form controls) and the fallback colours. */
  type: 'light' | 'dark'
  colors: Record<ColorToken, string>
}

export const DARK_THEME: Theme = {
  id: 'dark',
  name: 'Dark',
  type: 'dark',
  colors: {
    // VS Code Dark Modern: editor, side bar and border greys, text and description.
    background: '#1f1f1f',
    foreground: '#cccccc',
    descriptionForeground: '#9d9d9d',
    'panel.background': 'rgba(24, 24, 24, 0.88)',
    'panel.border': '#2b2b2b',
    // VS Code's blue. As text (the date) it is mixed with the text colour (index.css),
    // as the panel lets a bright map through: grey text on it is 4.6:1 at the least.
    accent: '#3794ff',
    'accent.background': 'rgba(55, 148, 255, 0.18)',
    'button.background': '#313131',
    'button.hoverBackground': '#3c3c3c',
    'input.background': '#313131',
    // VS Code's own #3c3c3c is too faint for a control's edge; 3.5:1 on the panel.
    'checkbox.border': '#6e6e6e',
    'list.hoverBackground': '#2a2d2e',
    'surface.background': 'rgba(255, 255, 255, 0.06)',
    divider: '#2b2b2b',
    // Wikipedia's night-mode link blue.
    'textLink.foreground': '#88a3e8',
    errorForeground: '#f85149',
    'error.background': 'rgba(248, 81, 73, 0.12)',
    'slider.track': '#454545',
    'scrollbar.thumb': 'rgba(121, 121, 121, 0.4)',
    'widget.shadow': 'rgba(0, 0, 0, 0.5)',
    'chart.grid': 'rgba(255, 255, 255, 0.08)',
    'chart.axis': 'rgba(255, 255, 255, 0.35)',
    // Validated with the dataviz skill against both the dark and light panels.
    'chart.series1': '#3987e5',
    'chart.series2': '#d95926',
    // A red pin like Wikipedia's location maps: 3.5:1 on the map's water, 6:1 on land.
    'map.marker': '#b32424',
  },
}

export const LIGHT_THEME: Theme = {
  id: 'light',
  name: 'Light',
  type: 'light',
  colors: {
    // Wikipedia (Vector 2022, Codex): page, text, subtle text, rules and boxes.
    background: '#ffffff',
    foreground: '#202122',
    descriptionForeground: '#54595d',
    'panel.background': 'rgba(255, 255, 255, 0.93)',
    // Codex's subtle border: the panels' shadows do the rest.
    'panel.border': '#c8ccd1',
    // Wikipedia's link and progressive blue, also text (the date): 5.4:1 on white.
    accent: '#3366cc',
    'accent.background': 'rgba(51, 102, 204, 0.1)',
    'button.background': '#f8f9fa',
    'button.hoverBackground': '#eaecf0',
    'input.background': '#ffffff',
    'checkbox.border': '#72777d',
    'list.hoverBackground': '#eaecf0',
    'surface.background': '#f8f9fa',
    divider: '#eaecf0',
    'textLink.foreground': '#3366cc',
    errorForeground: '#bf3c2c',
    'error.background': 'rgba(191, 60, 44, 0.1)',
    'slider.track': '#c8ccd1',
    // VS Code Light Modern's scroll bar and widget shadow.
    'scrollbar.thumb': 'rgba(100, 100, 100, 0.4)',
    'widget.shadow': 'rgba(0, 0, 0, 0.16)',
    'chart.grid': 'rgba(32, 33, 34, 0.1)',
    'chart.axis': 'rgba(32, 33, 34, 0.4)',
    'chart.series1': '#3987e5',
    'chart.series2': '#d95926',
    'map.marker': '#b32424',
  },
}

export const BUILT_IN_THEMES: readonly Theme[] = [DARK_THEME, LIGHT_THEME]

/** The built-in theme of each type, for the colours an imported one leaves out. */
export const BASE_THEMES = { dark: DARK_THEME, light: LIGHT_THEME } as const

/** The theme choice that follows the device's light/dark setting. */
export const SYSTEM_THEME_ID = 'system'

/** A saved theme choice: a theme's id, or SYSTEM_THEME_ID. */
export type ThemeChoice = string

/**
 * The theme for a choice, among `themes` (built-in and imported ones).
 * An unknown id (a theme since removed) falls back to the device's setting.
 */
export function resolveTheme(
  choice: ThemeChoice,
  prefersLight: boolean,
  themes: readonly Theme[] = BUILT_IN_THEMES,
): Theme {
  const chosen = themes.find((t) => t.id === choice)
  if (chosen) return chosen
  return prefersLight ? LIGHT_THEME : DARK_THEME
}

/** A problem with a theme, worded for the person importing it. */
export class ThemeError extends Error {}

/**
 * A theme from JSON with PhiloTerra's own tokens ({ name, type, colors }).
 * Colours it leaves out come from the built-in theme of its type, and tokens
 * PhiloTerra doesn't have are skipped. Throws a ThemeError if it isn't a
 * theme, or if one of its colours isn't a colour.
 */
export function parseTheme(json: unknown, id: string): Theme {
  if (typeof json !== 'object' || json === null) throw new ThemeError('A theme is a JSON object.')
  const { name, type, colors } = json as Record<string, unknown>
  if (typeof name !== 'string' || !name.trim()) throw new ThemeError('A theme needs a “name”.')
  if (type !== 'light' && type !== 'dark') {
    throw new ThemeError('A theme’s “type” has to be “light” or “dark”.')
  }
  const own =
    typeof colors === 'object' && colors !== null ? (colors as Record<string, unknown>) : {}
  const merged = { ...BASE_THEMES[type].colors }
  for (const token of Object.keys(COLOR_TOKENS) as ColorToken[]) {
    const value = own[token]
    if (value === undefined) continue
    if (typeof value !== 'string' || !parseColor(value)) {
      throw new ThemeError(
        `“${token}” has to be a colour such as #1f1f1f or rgba(31, 31, 31, 0.9), not ${JSON.stringify(value)?.slice(0, 60)}.`,
      )
    }
    merged[token] = value.trim()
  }
  return { id, name: name.trim(), type, colors: merged }
}
