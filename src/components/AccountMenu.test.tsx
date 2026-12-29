// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useAccountDialog } from '../account/dialog'
import { article, fakeData, note, VIEW } from '../account/fakeData'
import { viewLabel } from '../account/library'
import type { AccountData, AccountService } from '../account/service'
import { useAccountStore } from '../account/store'
import { useAppStore } from '../state/store'
import { AccountMenu } from './AccountMenu'
import { SaveArticleButton } from './SaveArticleButton'

// React needs this to run act() outside a test framework it knows.
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let container: HTMLDivElement
let root: Root

const service = (data: AccountData = fakeData().data) =>
  ({
    watch: vi.fn(),
    signUp: vi.fn(async () => {}),
    signIn: vi.fn(async () => {}),
    signOut: vi.fn(async () => {}),
    sendVerification: vi.fn(async () => {}),
    checkVerified: vi.fn(async () => false),
    sendPasswordReset: vi.fn(async () => {}),
    deleteAccount: vi.fn(async () => {}),
    data: vi.fn(async () => data),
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
  useAccountDialog.setState({ tab: null, last: null, reason: null })
  vi.useRealTimers()
  vi.restoreAllMocks()
})

/** What the dialog's status messages say (their places are on the page while empty, too). */
const said = () =>
  [...container.querySelectorAll('[role="status"]')].map((s) => s.textContent).join('')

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
function type(field: HTMLInputElement | HTMLTextAreaElement, value: string) {
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), 'value')!.set!.call(field, value)
  field.dispatchEvent(new Event('input', { bubbles: true }))
}

/** Lets the fake database's answers arrive. */
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)))

const ADA = { id: 'u1', email: 'ada@example.org', verified: true }
function signIn(data: AccountData) {
  const s = service(data)
  useAccountStore.setState({ status: { kind: 'signed-in', user: ADA, service: s } })
  return s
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
      user: { id: 'u1', email: 'ada@example.org', verified: true },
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
    status: {
      kind: 'signed-in',
      user: { id: 'u1', email: 'ada@example.org', verified: true },
      service: s,
    },
  })
  await open()
  await act(async () => button('Account').click()) // the tab, not the top-bar button
  await act(async () => button('Delete my account…').click())
  type(input('password'), 'analytical')
  await act(async () => button('Delete my account').click())
  expect(s.deleteAccount).toHaveBeenCalledWith('analytical')
})

it('lists saved articles newest first, goes to where one was saved, and takes one out', async () => {
  const { data, stored } = fakeData([article('old', 1), article('new', 2)])
  signIn(data)
  await open()
  await settle()
  const titles = () => [...container.querySelectorAll('.saved-list a')].map((a) => a.textContent)
  expect(titles()).toEqual(['Article new', 'Article old'])

  await act(async () => button('Remove Article old').click())
  expect(titles()).toEqual(['Article new'])
  await settle()
  expect(stored.articles.has('old')).toBe(false)

  const goTo = vi.fn()
  useAppStore.setState({ goTo })
  await act(async () => button(`Go to ${viewLabel(VIEW)}`).click())
  expect(goTo).toHaveBeenCalledWith(expect.objectContaining({ year: 1582 }))
  expect(container.querySelector('dialog')).toBeNull()
})

it("says why saved articles didn't load, and loads them again", async () => {
  const { data } = fakeData([article('a')])
  data.articles.mockRejectedValueOnce(Object.assign(new Error('offline'), { code: 'unavailable' }))
  signIn(data)
  await open()
  await settle()
  expect(container.querySelector('[role="alert"]')?.textContent).toContain(
    "Couldn't load your saved articles. Couldn't reach the account service.",
  )
  await act(async () => button('Try again').click())
  await settle()
  expect(container.querySelector('.saved-list')?.textContent).toContain('Article a')
})

it('saves an article from its bookmark, with the place and moment on screen', async () => {
  const { data, stored } = fakeData()
  signIn(data)
  const a = {
    id: 'enwiki-1',
    title: 'Honnō-ji',
    url: 'https://x',
    description: null,
    thumbnail: null,
  }
  await act(async () => root.render(<SaveArticleButton article={a} />))
  await settle()
  const bookmark = button('Save Honnō-ji')
  expect(bookmark.getAttribute('aria-pressed')).toBe('false')

  await act(async () => bookmark.click())
  expect(bookmark.getAttribute('aria-pressed')).toBe('true')
  await settle()
  expect(stored.articles.get('enwiki-1')?.view.year).toBe(useAppStore.getState().year)

  await act(async () => bookmark.click()) // and out again
  await settle()
  expect(stored.articles.has('enwiki-1')).toBe(false)
})

it('asks someone signed out to sign in, from a bookmark', async () => {
  useAccountStore.setState({ status: { kind: 'signed-out', service: service() } })
  const a = {
    id: 'enwiki-1',
    title: 'Honnō-ji',
    url: 'https://x',
    description: null,
    thumbnail: null,
  }
  await act(async () =>
    root.render(
      <>
        <AccountMenu />
        <SaveArticleButton article={a} />
      </>,
    ),
  )
  await act(async () => button('Save Honnō-ji').click())
  expect(selectedTab()?.textContent).toBe('Account')
  expect(container.textContent).toContain('Sign in or create an account to save articles.')
})

it('keeps a note as it is written, and what was typed when the dialog closes', async () => {
  const { data, stored } = fakeData([], [note('n', 'Kyoto')])
  signIn(data)
  await open()
  await settle()
  await act(async () => button('Notepad').click())
  expect(container.querySelector('textarea')?.value).toBe('Kyoto')

  await act(async () => button('New note').click())
  const fresh = container.querySelector('textarea')!
  expect(document.activeElement).toBe(fresh)

  vi.useFakeTimers()
  await act(async () => type(fresh, 'Honnō-ji'))
  expect(container.textContent).toContain('Saving…')
  expect(data.putNote).not.toHaveBeenCalled() // not on every key
  await act(() => vi.advanceTimersByTimeAsync(800))
  expect(container.textContent).toContain('Saved')
  expect([...stored.notes.values()].map((n) => n.text).sort()).toEqual(['Honnō-ji', 'Kyoto'])

  await act(async () => type(fresh, 'Honnō-ji, 1582'))
  await act(async () => useAccountDialog.getState().close())
  await act(() => vi.advanceTimersByTimeAsync(0))
  expect([...stored.notes.values()].map((n) => n.text)).toContain('Honnō-ji, 1582')
})

it('asks before deleting a note with something in it', async () => {
  const { data, stored } = fakeData([], [note('n', 'Kyoto')])
  signIn(data)
  await open()
  await settle()
  await act(async () => button('Notepad').click())
  await act(async () => button(`Delete the note at ${viewLabel(VIEW)}`).click())
  expect(data.deleteNote).not.toHaveBeenCalled()
  await act(async () => button('Delete').click())
  await settle()
  expect(stored.notes.size).toBe(0)
  expect(container.textContent).toContain('No notes yet.')
})

it('answers a sign-up the same whoever has the address, and says to confirm it', async () => {
  const s = service()
  useAccountStore.setState({ status: { kind: 'signed-out', service: s } })
  await open()
  await act(async () => button('Create an account').click())
  type(input('email'), 'ada@example.org')
  type(input('password'), 'analytical')
  await act(async () => button('Create account').click())
  expect(s.signUp).toHaveBeenCalledWith('ada@example.org', 'analytical')
  expect(said()).toContain("We've emailed ada@example.org.")
  button('Sign in') // ready to sign in once confirmed
})

it('asks for the address to be confirmed before anything can be kept', async () => {
  const s = service()
  const signedIn = (verified: boolean) =>
    useAccountStore.setState({
      status: { kind: 'signed-in', user: { ...ADA, verified }, service: s },
    })
  signedIn(false)
  await open()
  expect(container.textContent).toContain('Your email address has to be confirmed first.')
  expect(s.data).not.toHaveBeenCalled()

  await act(async () => button('Confirm your email address').click())
  await act(async () => button("I've confirmed it").click())
  expect(container.textContent).toContain("The address isn't confirmed yet.")
  await act(async () => button('Email me the link again').click())
  expect(s.sendVerification).toHaveBeenCalledOnce()

  await act(async () => signedIn(true))
  expect(container.textContent).not.toContain('Confirm your email address')
})
