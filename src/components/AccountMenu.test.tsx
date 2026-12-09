// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { AccountService } from '../account/service'
import { useAccountStore } from '../account/store'
import { AccountMenu } from './AccountMenu'

// React needs this to run act() outside a test framework it knows.
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let container: HTMLDivElement
let root: Root

const service = () =>
  ({
    watch: vi.fn(),
    signUp: vi.fn(async () => {}),
    signIn: vi.fn(async () => {}),
    signOut: vi.fn(async () => {}),
    sendPasswordReset: vi.fn(async () => {}),
    deleteAccount: vi.fn(async () => {}),
  }) satisfies AccountService

beforeEach(() => {
  // jsdom has <dialog> but not its modal methods.
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.open = true
  }
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.open = false
  }
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  useAccountStore.setState({ status: { kind: 'unavailable' } })
  vi.restoreAllMocks()
})

const button = (name: string) => {
  const found = [...container.querySelectorAll('button')].find(
    (b) => (b.getAttribute('aria-label') ?? b.textContent) === name,
  )
  if (!found) throw new Error(`No button "${name}"`)
  return found
}
const input = (name: string) => container.querySelector<HTMLInputElement>(`input[name="${name}"]`)!
const selectedTab = () => container.querySelector('[role="tab"][aria-selected="true"]')

/** Types into a field the way React notices: the native setter, then an input event. */
function type(field: HTMLInputElement, value: string) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field, value)
  field.dispatchEvent(new Event('input', { bubbles: true }))
}

async function open() {
  await act(async () => root.render(<AccountMenu />))
  await act(async () =>
    container.querySelector<HTMLButtonElement>('.account-menu > button')!.click(),
  )
}

it('opens on the Account tab when signed out, and signs in', async () => {
  const s = service()
  useAccountStore.setState({ status: { kind: 'signed-out', service: s } })
  await open()
  expect(selectedTab()?.textContent).toBe('Account')

  type(input('email'), 'ada@example.org')
  type(input('password'), 'analytical')
  await act(async () => button('Sign in').click())
  expect(s.signIn).toHaveBeenCalledWith('ada@example.org', 'analytical')
})

it('says what went wrong, in plain words', async () => {
  const s = service()
  s.signIn.mockRejectedValueOnce(
    Object.assign(new Error('Firebase: Error (auth/invalid-credential).'), {
      code: 'auth/invalid-credential',
    }),
  )
  useAccountStore.setState({ status: { kind: 'signed-out', service: s } })
  await open()
  type(input('email'), 'ada@example.org')
  type(input('password'), 'wrong!')
  await act(async () => button('Sign in').click())
  expect(container.querySelector('[role="alert"]')?.textContent).toBe(
    "The email address or password isn't right.",
  )
})

it('opens on Saved articles when signed in, and moves between tabs with the arrow keys', async () => {
  useAccountStore.setState({
    status: {
      kind: 'signed-in',
      user: { id: 'u1', email: 'ada@example.org' },
      service: service(),
    },
  })
  await open()
  expect(selectedTab()?.textContent).toBe('Saved articles')

  const press = (key: string) =>
    act(async () => {
      selectedTab()!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
    })
  await press('ArrowRight')
  expect(selectedTab()?.textContent).toBe('Notepad')
  expect(document.activeElement).toBe(selectedTab())
  await press('ArrowRight')
  await press('ArrowRight') // round to the first again
  expect(selectedTab()?.textContent).toBe('Saved articles')
  await press('End')
  expect(container.textContent).toContain('Signed in as ada@example.org.')
})

it('asks for the password again before deleting the account', async () => {
  const s = service()
  useAccountStore.setState({
    status: { kind: 'signed-in', user: { id: 'u1', email: 'ada@example.org' }, service: s },
  })
  await open()
  await act(async () => button('Account').click()) // the tab, not the top-bar button
  await act(async () => button('Delete my account…').click())
  type(input('password'), 'analytical')
  await act(async () => button('Delete my account').click())
  expect(s.deleteAccount).toHaveBeenCalledWith('analytical')
})
