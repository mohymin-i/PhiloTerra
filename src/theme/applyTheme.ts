import { useAppStore } from '../state/store'
import { BUILT_IN_THEMES, COLOR_TOKENS, resolveTheme, type ColorToken, type Theme } from './themes'

/** Sets a theme's colours as the CSS custom properties the stylesheet reads. */
export function applyTheme(theme: Theme, root: HTMLElement = document.documentElement): void {
  for (const [token, property] of Object.entries(COLOR_TOKENS)) {
    root.style.setProperty(property, theme.colors[token as ColorToken])
  }
  root.style.colorScheme = theme.type
  root.dataset.theme = theme.type
  // The browser's own toolbar colour on phones.
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', theme.colors.background)
}

/**
 * Applies the chosen theme now (call before the first render, so there is no
 * flash of the other one) and whenever the choice changes, or for "match
 * device", whenever the device switches between light and dark.
 */
export function startThemeSync(): () => void {
  const media = window.matchMedia('(prefers-color-scheme: light)')
  const apply = () => {
    const { theme, importedThemes } = useAppStore.getState()
    applyTheme(resolveTheme(theme, media.matches, [...BUILT_IN_THEMES, ...importedThemes]))
  }
  apply()
  const unsubscribe = useAppStore.subscribe((s, prev) => {
    if (s.theme !== prev.theme || s.importedThemes !== prev.importedThemes) apply()
  })
  media.addEventListener('change', apply)
  return () => {
    unsubscribe()
    media.removeEventListener('change', apply)
  }
}
