/**
 * Whether a theme's text can be made out: asked of a theme as it is imported,
 * and again as saved ones are loaded, since one whose text can't be read
 * would leave no way back to Settings.
 */
import { contrast, over, parseColor, type Rgba } from './color'
import { ThemeError, type ColorToken, type Theme } from './themes'

/** Least contrast for a theme someone wrote themselves (WCAG 2 AA for large text and shapes). */
const LEAST_CONTRAST = 3
/** Less for the accent, which bright themes keep pale: enough for a button's label to show. */
const LEAST_ACCENT = 2

const BLACK: Rgba = [0, 0, 0, 1]
const WHITE: Rgba = [255, 255, 255, 1]

/** Text and what it is written on; the controls and boxes lie on a page or panel. */
const TEXT: { token: ColorToken; what: string; controls: ColorToken[] }[] = [
  {
    token: 'foreground',
    what: 'text',
    controls: [
      'surface.background',
      'button.background',
      'button.hoverBackground',
      'input.background',
      'list.hoverBackground',
    ],
  },
  { token: 'descriptionForeground', what: 'muted text', controls: [] },
  { token: 'textLink.foreground', what: 'link text', controls: [] },
  { token: 'errorForeground', what: 'error text', controls: ['error.background'] },
]

/** Throws a ThemeError, worded for the person importing it, if a theme's text can't be read. */
export function checkReadable(theme: Theme): void {
  const color = (token: ColorToken) => parseColor(theme.colors[token])!
  const background = color('background')
  // Dialogs lie over the page and a shadow of the theme's own: a see-through
  // background could be any colour there, so nothing on it could be judged.
  if (background[3] < 1) {
    throw new ThemeError('This theme’s “background” is see-through; it has to be a solid colour.')
  }
  // The map shows through the panels, and may be anything from black to white.
  const panel = color('panel.background')
  const pages = [background, over(panel, BLACK), over(panel, WHITE)]
  for (const { token, what, controls } of TEXT) {
    const behind = pages.flatMap((page) => [page, ...controls.map((c) => over(color(c), page))])
    const least = Math.min(...behind.map((on) => contrast(over(color(token), on), on)))
    if (least < LEAST_CONTRAST) {
      throw new ThemeError(
        `This theme’s ${what} is too faint to read: its contrast is ${least.toFixed(1)}:1 at the least, and it needs ${LEAST_CONTRAST}:1.`,
      )
    }
  }
  // Main buttons write in the background's colour on the accent (index.css).
  if (contrast(over(color('accent'), background), background) < LEAST_ACCENT) {
    throw new ThemeError('This theme’s “accent” is too close to its background to be made out.')
  }
}
