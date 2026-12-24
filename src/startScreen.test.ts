import { expect, it, vi } from 'vitest'
// @ts-expect-error jsdom comes without types, and only this test opens a page of its own.
import { JSDOM, VirtualConsole } from 'jsdom'
import html from '../index.html?raw'
import { BUILT_IN_THEMES, COLOR_TOKENS, type ColorToken } from './theme/themes'

/** The page before the app's code arrives, on a device with these things saved. */
function open(saved: Record<string, unknown> = {}, prefersLight = false) {
  const { window }: { window: Window & typeof globalThis } = new JSDOM(html, {
    runScripts: 'dangerously',
    url: 'https://example.org/app/',
    virtualConsole: new VirtualConsole(),
    beforeParse(w: Window) {
      w.matchMedia = vi.fn(() => ({ matches: prefersLight })) as unknown as typeof w.matchMedia
      for (const [key, value] of Object.entries(saved)) {
        w.localStorage.setItem(key, JSON.stringify(value))
      }
    },
  })
  const { document } = window
  const text = () => document.querySelector('.start-screen')!.textContent!.replace(/\s+/g, ' ')
  const color = (name: string) =>
    window.getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  return { window, document, text, color }
}

const START_TOKENS: ColorToken[] = [
  'background',
  'foreground',
  'descriptionForeground',
  'button.background',
  'panel.border',
]

it('starts in the built-in themes’ own colours', () => {
  for (const theme of BUILT_IN_THEMES) {
    const { color } = open({ 'philoterra.theme.v1': theme.id })
    for (const token of START_TOKENS) {
      expect(color(COLOR_TOKENS[token]), `${theme.id} ${token}`).toBe(theme.colors[token])
    }
  }
})

it('follows the default, the device and an imported theme', () => {
  expect(open({}, true).color('--bg')).toBe('#1f1f1f')
  expect(open({ 'philoterra.theme.v1': 'system' }, true).color('--bg')).toBe('#ffffff')
  expect(open({ 'philoterra.theme.v1': 'system' }, false).color('--bg')).toBe('#1f1f1f')
  const mine = { id: 'mine', name: 'Mine', type: 'light', colors: { background: '#fdf6e3' } }
  const { color } = open({ 'philoterra.theme.v1': 'mine', 'philoterra.themes.v1': [mine] })
  expect(color('--bg')).toBe('#fdf6e3')
  expect(color('--text')).toBe('#202122')
})

it('reads the theme from where the app saves it', async () => {
  const saved: Record<string, unknown> = {}
  vi.stubGlobal('localStorage', {
    getItem: () => null,
    setItem: (key: string, value: string) => {
      saved[key] = JSON.parse(value)
    },
  })
  const { useAppStore } = await import('./state/store')
  const light = BUILT_IN_THEMES[1]
  const colors = { ...light.colors, background: '#fdf6e3' }
  useAppStore.getState().addTheme({ ...light, id: 'mine', colors })
  vi.unstubAllGlobals()
  expect(open(saved).color('--bg')).toBe('#fdf6e3')
})

it('says so, with Try again, when the code can’t be fetched', () => {
  const { window, document, text } = open()
  expect(text()).toContain('Loading the globe…')
  const script = document.querySelector('script[type="module"]')!
  script.dispatchEvent(new window.Event('error'))
  script.dispatchEvent(new window.Event('error'))
  expect(text()).toContain("couldn't load")
  expect(text()).not.toContain('Loading')
  expect(document.querySelectorAll('button')).toHaveLength(1)
})

it('says so when the code can’t run, but not for an image that fails', () => {
  const { window, document, text } = open()
  document.body.append(document.createElement('img'))
  document.querySelector('img')!.dispatchEvent(new window.Event('error'))
  expect(text()).toContain('Loading the globe…')
  window.dispatchEvent(new window.ErrorEvent('error', { message: 'SyntaxError' }))
  expect(text()).toContain("couldn't start")
})
