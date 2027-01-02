/** Themes the user has imported, kept on this device only. */
import { readJson, writeJson } from '../lib/storage'
import { checkReadable } from './readableTheme'
import { parseTheme, type Theme } from './themes'

const KEY = 'philoterra.themes.v1'

export function loadThemes(): Theme[] {
  const saved = readJson<unknown>(KEY, [])
  if (!Array.isArray(saved)) return []
  return saved.flatMap((theme: Theme) => {
    try {
      // Read again, so a theme saved before a token existed gets that colour too.
      const read = parseTheme(theme, String(theme.id))
      // And checked again: one saved before a check existed may not pass it.
      checkReadable(read)
      return [read]
    } catch (error) {
      console.warn('Skipped a saved theme that can’t be read:', error)
      return []
    }
  })
}

/** Returns false if this device won't store data (e.g. private mode). */
export function saveThemes(themes: readonly Theme[]): boolean {
  return writeJson(KEY, themes)
}

/** Adds a theme, in place of one with the same id. */
export function withTheme(themes: readonly Theme[], theme: Theme): Theme[] {
  return themes.some((t) => t.id === theme.id)
    ? themes.map((t) => (t.id === theme.id ? theme : t))
    : [...themes, theme]
}
