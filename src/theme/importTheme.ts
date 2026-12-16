/**
 * Reading a colour theme from a file the user picks: one for VS Code, or one
 * written for PhiloTerra with its own tokens (COLOR_TOKENS in themes.ts).
 *
 * VS Code themes rarely name every colour, and style an editor, not a map. So
 * the theme's own backgrounds, text, links and errors are taken, and the rest
 * (buttons, dividers, tracks) are shades of its side bar about as strong as
 * the built-in themes'. Text, links and controls are darkened or lightened
 * where they would be too faint to read (WCAG 2 AA: 4.5:1, or 3:1 for shapes).
 */
import {
  contrast,
  formatColor,
  inkFor,
  isDark,
  mix,
  over,
  parseColor,
  readable,
  withAlpha,
  type Rgba,
} from './color'
import { BASE_THEMES, parseTheme, ThemeError, type ColorToken, type Theme } from './themes'

/** Theme files are tens of kilobytes; anything far bigger is some other file. */
const MAX_FILE_BYTES = 2_000_000
/** Least contrast for text, and for shapes such as a checkbox's edge (WCAG 2 AA). */
const TEXT_CONTRAST = 4.5
const SHAPE_CONTRAST = 3
const MAX_NAME_LENGTH = 60

/** JSON with comments and trailing commas, as VS Code's theme files are written. */
export function parseJsonc(text: string): unknown {
  // Strings are matched too, so what looks like a comment inside one is kept.
  const keepStrings = (match: string) => (match.startsWith('"') ? match : '')
  return JSON.parse(
    text
      .replace(/"(?:\\.|[^"\\])*"|\/\/.*|\/\*[^]*?\*\//g, keepStrings)
      .replace(/"(?:\\.|[^"\\])*"|,(?=\s*[}\]])/g, keepStrings),
  )
}

/** "monokai-color-theme.json" → "Monokai", for the many themes without a name of their own. */
function nameFromFile(fileName: string): string {
  const words = fileName
    .replace(/\.[^.]*$/, '')
    .replace(/[-_ ]color[-_ ]theme$/i, '')
    .replace(/[-_]+/g, ' ')
    .trim()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

/** PhiloTerra's colours from a VS Code theme's; those left out come from the built-in theme. */
function fromVsCode(
  colors: Record<string, unknown>,
  background: Rgba,
): Partial<Record<ColorToken, string>> {
  const dark = isDark(background)
  const ink = inkFor(background)
  const base = BASE_THEMES[dark ? 'dark' : 'light'].colors
  /** The first of these tokens the theme sets, as it looks on an opaque colour. */
  const own = (tokens: string[], under: Rgba): Rgba | null => {
    for (const token of tokens) {
      // Like VS Code, skip a value that isn't a colour (some themes leave "").
      const color = parseColor(colors[token])
      if (color && color[3] > 0) return over(color, under)
    }
    return null
  }
  const builtIn = (token: ColorToken) => parseColor(base[token])!

  // Some themes put a dark side bar by a light editor: text must read on both.
  const sideBar = own(['sideBar.background'], background)
  const panel = sideBar && isDark(sideBar) === dark ? sideBar : background
  // Controls and boxes stand out towards the text's colour, as in the built-in
  // themes, or away from it on mid-greys, where text would stop reading on them.
  const strongest = mix(panel, ink, 0.15)
  const lean = contrast(strongest, ink) >= TEXT_CONTRAST ? ink : inkFor(ink)
  const shade = (darkShare: number, lightShare: number) =>
    mix(panel, lean, dark ? darkShare : lightShare)
  /** The theme's own shade of the panel, unless it is strong enough to need its own text colour. */
  const gentle = (token: string, fallback: Rgba) => {
    const color = own([token], panel)
    const fits = color && contrast(color, panel) < 1.6 && contrast(color, ink) >= TEXT_CONTRAST
    return fits ? color : fallback
  }
  const button = shade(0.1, 0.03)
  const buttonHover = shade(0.15, 0.08)
  const input = gentle('input.background', button)
  const hover = gentle('list.hoverBackground', shade(0.08, 0.08))

  // Where text lies: muted text, links and the accent on pages and the boxes
  // in them, ordinary text on controls too.
  const box = withAlpha(lean, dark ? 0.06 : 0.03)
  const pages = [background, panel, over(box, panel)]
  const controls = [button, buttonHover, input, hover]
  const text = (color: Rgba, on = pages) => readable(color, on, TEXT_CONTRAST, ink)
  const shape = (color: Rgba) => readable(color, pages, SHAPE_CONTRAST, ink)

  const foreground = text(
    own(['foreground', 'sideBar.foreground', 'editor.foreground'], panel) ?? builtIn('foreground'),
    [...pages, ...controls],
  )
  const accent = text(
    own(
      ['textLink.foreground', 'activityBarBadge.background', 'button.background', 'focusBorder'],
      panel,
    ) ?? builtIn('accent'),
  )
  const error = text(
    own(['errorForeground', 'editorError.foreground'], panel) ?? builtIn('errorForeground'),
  )
  // Many themes' borders match what they surround; buttons and boxes here need an edge.
  const edge = own(['contrastBorder', 'sideBar.border', 'panel.border'], panel)
  const border = edge && contrast(edge, panel) >= 1.15 ? edge : shade(0.12, 0.15)

  const result: Partial<Record<ColorToken, Rgba>> = {
    background,
    foreground,
    descriptionForeground: text(
      own(['descriptionForeground'], panel) ?? mix(foreground, panel, 0.25),
    ),
    // Opaque, as VS Code's side bar is, so text has the contrast checked here whatever the map shows.
    'panel.background': panel,
    'panel.border': border,
    accent,
    'accent.background': withAlpha(accent, builtIn('accent.background')[3]),
    'button.background': button,
    'button.hoverBackground': buttonHover,
    'input.background': input,
    'checkbox.border': shape(own(['checkbox.border'], panel) ?? border),
    'list.hoverBackground': hover,
    'surface.background': box,
    divider: border,
    'textLink.foreground': text(own(['textLink.foreground'], panel) ?? accent),
    errorForeground: error,
    'error.background': withAlpha(error, builtIn('error.background')[3]),
    'slider.track': shade(0.2, 0.2),
    // Told apart from each other by the built-in hues; only as dark or light as the panel needs.
    'chart.series1': shape(builtIn('chart.series1')),
    'chart.series2': shape(builtIn('chart.series2')),
  }
  return Object.fromEntries(Object.entries(result).map(([k, color]) => [k, formatColor(color)]))
}

/** A theme whose text can't be made out would leave no way back to Settings. */
function checkReadable(theme: Theme): void {
  const color = (token: ColorToken) => parseColor(theme.colors[token])!
  // (A see-through background is judged with the worst behind it.)
  const background = over(color('background'), inkFor(color('background')))
  for (const on of [background, over(color('panel.background'), background)]) {
    const ratio = contrast(over(color('foreground'), on), on)
    if (ratio < SHAPE_CONTRAST) {
      throw new ThemeError(
        `This theme’s text is too faint to read: its contrast is ${ratio.toFixed(1)}:1, and it needs at least ${SHAPE_CONTRAST}:1.`,
      )
    }
  }
}

/** A theme from a file's text, or a ThemeError saying what is wrong with it. */
export function importTheme(text: string, fileName: string): Theme {
  let json: unknown
  try {
    json = parseJsonc(text)
  } catch {
    throw new ThemeError('This file isn’t JSON, so it can’t be a theme.')
  }
  const { name, type, colors, include } = (json ?? {}) as Record<string, unknown>
  const given =
    typeof colors === 'object' && colors !== null ? (colors as Record<string, unknown>) : {}
  const ownName = typeof name === 'string' ? name.trim() : ''
  const title = (ownName || nameFromFile(fileName)).slice(0, MAX_NAME_LENGTH)
  // The same name again replaces the theme, so one can be edited and imported anew.
  const id = `imported:${title}`

  let theme: Theme
  if ('background' in given) {
    theme = parseTheme({ name: title, type, colors: given }, id)
  } else {
    const background = parseColor(given['editor.background'])
    if (!background) {
      throw new ThemeError(
        typeof include === 'string'
          ? `This theme takes its colours from another file (${include}). In VS Code, choose the theme and run “Developer: Generate Color Theme From Current Settings” to get one file with them all.`
          : 'This file has no theme colours: a VS Code theme sets “editor.background”, one for PhiloTerra “background”.',
      )
    }
    const opaque = withAlpha(background, 1)
    // VS Code themes often leave out their type, so go by the background.
    theme = parseTheme(
      {
        name: title,
        type: isDark(opaque) ? 'dark' : 'light',
        colors: fromVsCode(given, opaque),
      },
      id,
    )
  }
  checkReadable(theme)
  return theme
}

export async function readThemeFile(file: File): Promise<Theme> {
  if (file.size > MAX_FILE_BYTES) throw new ThemeError('This file is too big to be a theme.')
  let text: string
  try {
    text = await file.text()
  } catch {
    throw new ThemeError('This file couldn’t be read.')
  }
  return importTheme(text, file.name)
}
