/**
 * Colour themes, shaped like VS Code's: a name, whether the theme is light or
 * dark, and colours by token name ("panel.background", "textLink.foreground").
 * The CSS reads each token as a custom property (COLOR_TOKENS), so a theme is
 * only values: one a user imports later (checked by `parseTheme`) works just
 * like the built-in ones. The map's own style and the planetarium's night sky
 * keep their colours in every theme.
 */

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
    background: '#0b0f17',
    foreground: '#e6e9ef',
    descriptionForeground: '#98a2b3',
    'panel.background': 'rgba(14, 20, 32, 0.86)',
    'panel.border': 'rgba(255, 255, 255, 0.1)',
    accent: '#f5b642',
    'accent.background': 'rgba(245, 182, 66, 0.18)',
    'button.background': 'rgba(255, 255, 255, 0.06)',
    'button.hoverBackground': 'rgba(255, 255, 255, 0.12)',
    'input.background': 'rgba(0, 0, 0, 0.3)',
    'checkbox.border': 'rgba(255, 255, 255, 0.35)',
    'list.hoverBackground': 'rgba(255, 255, 255, 0.08)',
    'surface.background': 'rgba(255, 255, 255, 0.06)',
    divider: 'rgba(255, 255, 255, 0.05)',
    'textLink.foreground': '#8fb8ff',
    errorForeground: '#e5484d',
    'error.background': 'rgba(229, 72, 77, 0.12)',
    'slider.track': 'rgba(255, 255, 255, 0.18)',
    'scrollbar.thumb': 'rgba(255, 255, 255, 0.2)',
    'widget.shadow': 'rgba(0, 0, 0, 0.6)',
    'chart.grid': 'rgba(255, 255, 255, 0.08)',
    'chart.axis': 'rgba(255, 255, 255, 0.35)',
    // Validated with the dataviz skill against both the dark and light panels.
    'chart.series1': '#3987e5',
    'chart.series2': '#d95926',
  },
}

export const LIGHT_THEME: Theme = {
  id: 'light',
  name: 'Light',
  type: 'light',
  colors: {
    background: '#eef1f5',
    foreground: '#18202c',
    descriptionForeground: '#566072',
    'panel.background': 'rgba(255, 255, 255, 0.92)',
    'panel.border': 'rgba(16, 24, 40, 0.14)',
    // Darker gold than the dark theme's: it is also text (the date), 5.4:1 on white.
    accent: '#9a5b00',
    'accent.background': 'rgba(154, 91, 0, 0.12)',
    'button.background': 'rgba(16, 24, 40, 0.05)',
    'button.hoverBackground': 'rgba(16, 24, 40, 0.1)',
    'input.background': 'rgba(255, 255, 255, 0.85)',
    'checkbox.border': 'rgba(16, 24, 40, 0.45)',
    'list.hoverBackground': 'rgba(16, 24, 40, 0.06)',
    'surface.background': 'rgba(16, 24, 40, 0.04)',
    divider: 'rgba(16, 24, 40, 0.08)',
    'textLink.foreground': '#1a56c4',
    errorForeground: '#c4282c',
    'error.background': 'rgba(196, 40, 44, 0.1)',
    'slider.track': 'rgba(16, 24, 40, 0.18)',
    'scrollbar.thumb': 'rgba(16, 24, 40, 0.25)',
    'widget.shadow': 'rgba(16, 24, 40, 0.25)',
    'chart.grid': 'rgba(16, 24, 40, 0.1)',
    'chart.axis': 'rgba(16, 24, 40, 0.4)',
    'chart.series1': '#3987e5',
    'chart.series2': '#d95926',
  },
}

export const BUILT_IN_THEMES: readonly Theme[] = [DARK_THEME, LIGHT_THEME]

/** The theme choice that follows the device's light/dark setting. */
export const SYSTEM_THEME_ID = 'system'

/** A saved theme choice: a theme's id, or SYSTEM_THEME_ID. */
export type ThemeChoice = string

/**
 * The theme for a choice, among `themes` (built-in, and later imported ones).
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

const isColor = (v: unknown): v is string =>
  typeof v === 'string' && v.length < 64 && /^(#[0-9a-f]{3,8}|rgba?\([\d\s.,%]+\))$/i.test(v.trim())

/**
 * A theme from user-supplied JSON in VS Code's shape ({ name, type, colors }),
 * for importing custom themes. Colours it leaves out come from the built-in
 * theme of its type; unknown tokens and values that aren't plain colours are
 * ignored. Throws if it isn't a theme at all.
 */
export function parseTheme(json: unknown, id: string): Theme {
  if (typeof json !== 'object' || json === null) throw new Error('A theme is a JSON object')
  const { name, type, colors } = json as Record<string, unknown>
  if (typeof name !== 'string' || !name.trim()) throw new Error('A theme needs a "name"')
  if (type !== 'light' && type !== 'dark') throw new Error('A theme\'s "type" is "light" or "dark"')
  const base = type === 'light' ? LIGHT_THEME : DARK_THEME
  const own =
    typeof colors === 'object' && colors !== null ? (colors as Record<string, unknown>) : {}
  const merged = { ...base.colors }
  for (const token of Object.keys(COLOR_TOKENS) as ColorToken[]) {
    const value = own[token]
    if (isColor(value)) merged[token] = value.trim()
  }
  return { id, name: name.trim(), type, colors: merged }
}
