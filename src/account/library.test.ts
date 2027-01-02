import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { article, fakeData, note, VIEW } from './fakeData'
import { createLibraryStore, SessionEnded } from './library'
import type { AccountData, AccountService, AccountUser } from './service'
import { createAccountStore } from './store'

const ADA: AccountUser = { id: 'u1', email: 'ada@example.org', verified: true }
const GRACE: AccountUser = { id: 'u2', email: 'grace@example.org', verified: true }
const denied = () => Object.assign(new Error('Missing permissions'), { code: 'unavailable' })

/** A service whose data is `data` (or, per user, `byUser`). */
function service(data: (user: AccountUser) => Promise<AccountData>): AccountService {
  return {
    watch: vi.fn(),
    signUp: vi.fn(),
    signIn: vi.fn(),
    signOut: vi.fn(),
    sendVerification: vi.fn(),
    checkVerified: vi.fn(),
    sendPasswordReset: vi.fn(),
    deleteAccount: vi.fn(),
    data: vi.fn(data),
  }
}

function setup(data: AccountData, now = () => 100) {
  const account = createAccountStore(null)
  const library = createLibraryStore(account, now)
  const s = service(async () => data)
  const signIn = (user = ADA, svc = s) =>
    account.setState({ status: { kind: 'signed-in', user, service: svc } })
  const signOut = () => account.setState({ status: { kind: 'signed-out', service: s } })
  return { account, library, signIn, signOut }
}

/** Lets pending promises settle. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

/** A promise to resolve or reject by hand. */
function deferred() {
  let resolve!: () => void
  let reject!: (error: unknown) => void
  const promise = new Promise<void>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

const items = <T>(listing: { kind: string; items?: T[] }) => {
  if (listing.kind !== 'ready') throw new Error(`The list is ${listing.kind}`)
  return listing.items!
}

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => {
  vi.restoreAllMocks()
})

it('loads the lists on signing in and forgets them on signing out', async () => {
  const { data } = fakeData([article('a')], [note('n', 'Hello')])
  const { library, signIn, signOut } = setup(data)
  expect(library.getState().articles.kind).toBe('off')

  signIn()
  expect(library.getState().articles.kind).toBe('loading')
  await settle()
  expect(items(library.getState().articles).map((a) => a.id)).toEqual(['a'])
  expect(items(library.getState().notes).map((n) => n.text)).toEqual(['Hello'])

  signOut()
  expect(library.getState().articles.kind).toBe('off')
  expect(library.getState().notes.kind).toBe('off')
})

it('keeps a list from showing for someone who signed in after it was asked for', async () => {
  const slow = deferred()
  const ada = fakeData([article('ada')])
  ada.data.articles.mockImplementation(async () => {
    await slow.promise
    return [article('ada')]
  })
  const grace = fakeData([article('grace')])
  const { library, signIn } = setup(ada.data)
  signIn()
  signIn(
    GRACE,
    service(async () => grace.data),
  )
  await settle()
  slow.resolve()
  await settle()
  expect(items(library.getState().articles).map((a) => a.id)).toEqual(['grace'])
})

it('says why a list failed to load, and loads it again', async () => {
  const { data } = fakeData([article('a')])
  data.articles.mockRejectedValueOnce(denied())
  const { library, signIn } = setup(data)
  signIn()
  await settle()
  expect(library.getState().articles.kind).toBe('failed')
  expect(library.getState().notes.kind).toBe('ready')

  library.getState().reload()
  await settle()
  expect(items(library.getState().articles)).toHaveLength(1)
  expect(data.notes).toHaveBeenCalledTimes(1) // the list that loaded isn't asked for again
})

it('saves an article with the view, first in the list, and takes it out again', async () => {
  const { data, stored } = fakeData([article('old')])
  const { library, signIn } = setup(data, () => 500)
  signIn()
  await settle()

  library
    .getState()
    .saveArticle(
      { id: 'new', title: 'New', url: 'https://x', description: 'd', thumbnail: null },
      VIEW,
    )
  // At once, before it is stored.
  expect(items(library.getState().articles).map((a) => a.id)).toEqual(['new', 'old'])
  await settle()
  expect(stored.articles.get('new')).toMatchObject({ title: 'New', view: VIEW, savedAt: 500 })

  library.getState().removeArticle('new')
  expect(items(library.getState().articles).map((a) => a.id)).toEqual(['old'])
  await settle()
  expect(stored.articles.has('new')).toBe(false)
})

it("puts back an article that couldn't be saved, and says so with Try again", async () => {
  const { data, stored } = fakeData()
  data.putArticle.mockRejectedValueOnce(denied())
  const { library, signIn } = setup(data)
  signIn()
  await settle()

  const a = { id: 'a', title: 'Kinkaku-ji', url: 'https://x', description: null, thumbnail: null }
  library.getState().saveArticle(a, VIEW)
  await settle()
  expect(items(library.getState().articles)).toEqual([])
  const { problem } = library.getState()
  expect(problem?.message).toBe(
    "“Kinkaku-ji” wasn't saved. Couldn't reach the account service. Check your connection and try again.",
  )

  problem?.retry?.()
  await settle()
  expect(stored.articles.has('a')).toBe(true)
  expect(items(library.getState().articles)).toHaveLength(1)
})

it("brings back an article that couldn't be taken out", async () => {
  const { data } = fakeData([article('a'), article('b', 2)])
  data.deleteArticle.mockRejectedValueOnce(denied())
  const { library, signIn } = setup(data)
  signIn()
  await settle()
  library.getState().removeArticle('a')
  await settle()
  expect(items(library.getState().articles).map((a) => a.id)).toContain('a')
  expect(library.getState().problem?.message).toMatch(/^“Article a” wasn't removed\./)
})

it('stores a note’s changes in the order they were made', async () => {
  const { data, stored } = fakeData()
  const first = deferred()
  data.putNote.mockImplementationOnce(async (n) => {
    await first.promise
    stored.notes.set(n.id, n)
  })
  const { library, signIn } = setup(data)
  signIn()
  await settle()

  const { id } = library.getState().addNote(VIEW)
  const one = library.getState().writeNote(id, 'Kyoto, 1582')
  const two = library.getState().writeNote(id, 'Kyoto, 1582: Honnō-ji')
  await settle()
  expect(data.putNote).toHaveBeenCalledTimes(1) // the second waits for the first
  first.resolve()
  await Promise.all([one, two])
  expect(stored.notes.get(id)?.text).toBe('Kyoto, 1582: Honnō-ji')
  expect(items(library.getState().notes)[0].text).toBe('Kyoto, 1582: Honnō-ji')
})

it('deletes a note after the changes still being stored, and only then', async () => {
  const { data, stored } = fakeData([], [note('n', 'Draft')])
  const write = deferred()
  data.putNote.mockImplementationOnce(async (n) => {
    await write.promise
    stored.notes.set(n.id, n)
  })
  const { library, signIn } = setup(data)
  signIn()
  await settle()

  void library.getState().writeNote('n', 'Draft, longer')
  library.getState().deleteNote('n')
  expect(items(library.getState().notes)).toEqual([])
  await settle()
  expect(data.deleteNote).not.toHaveBeenCalled()
  write.resolve()
  await settle()
  expect(stored.notes.has('n')).toBe(false)
})

it("rejects a note's change that couldn't be stored, keeping the text in the list", async () => {
  const { data } = fakeData([], [note('n', 'Draft')])
  data.putNote.mockRejectedValueOnce(denied())
  const { library, signIn } = setup(data)
  signIn()
  await settle()
  await expect(library.getState().writeNote('n', 'Draft, longer')).rejects.toMatchObject({
    code: 'unavailable',
  })
  expect(items(library.getState().notes)[0].text).toBe('Draft, longer')
})

it('forgets new notes that were never written in, without asking the database', async () => {
  const { data } = fakeData([], [note('stored', '')])
  const { library, signIn } = setup(data)
  signIn()
  await settle()
  const empty = library.getState().addNote(VIEW)
  const written = library.getState().addNote(VIEW)
  const deleted = library.getState().addNote(VIEW)
  await library.getState().writeNote(written.id, 'Something')
  library.getState().deleteNote(deleted.id)
  library.getState().discardEmptyNotes()
  const ids = items(library.getState().notes).map((n) => n.id)
  expect(ids.sort()).toEqual([written.id, 'stored'].sort())
  expect(data.putNote).toHaveBeenCalledTimes(1)
  expect(data.deleteNote).not.toHaveBeenCalled()
  expect(ids).not.toContain(empty.id)
})

/** Ada signed in, and `toGrace` to have Grace sign in after her on the same page. */
async function adaThenGrace() {
  const ada = fakeData([article('a')], [note('n', 'Private')])
  const grace = fakeData([article('g')], [note('m', 'Hers')])
  const { library, signIn } = setup(ada.data)
  signIn()
  await settle()
  return {
    ada,
    grace,
    library,
    toGrace: () =>
      signIn(
        GRACE,
        service(async () => grace.data),
      ),
  }
}

const shown = (library: ReturnType<typeof setup>['library']) => ({
  articles: items(library.getState().articles).map((a) => a.id),
  notes: items(library.getState().notes).map((n) => n.text),
  problem: library.getState().problem,
})
const HERS = { articles: ['g'], notes: ['Hers'], problem: null }

it('never shows a change that failed to whoever has signed in since', async () => {
  const slow = deferred()
  const ada = fakeData([article('a'), article('b')], [note('n', 'Private'), note('o', 'Other')])
  const fail = () => slow.promise
  ada.data.putArticle.mockImplementation(fail)
  ada.data.deleteArticle.mockImplementation(fail)
  ada.data.deleteNote.mockImplementation(fail)
  ada.data.putNote.mockImplementation(fail)
  const grace = fakeData([article('g')], [note('m', 'Hers')])
  const { library, signIn, signOut } = setup(ada.data)
  signIn()
  await settle()
  const did = library.getState()
  did.deleteNote('n')
  did.removeArticle('a')
  did.saveArticle(article('b'), VIEW)
  const written = did.writeNote('o', 'Other, longer')
  written.catch(() => {})
  did.deleteNote('o') // waits behind the change to it
  await settle()

  signOut()
  signIn(
    GRACE,
    service(async () => grace.data),
  )
  await settle()
  slow.reject(denied())
  await settle()
  expect(shown(library)).toEqual(HERS)
  await expect(written).rejects.toBeInstanceOf(SessionEnded)
  expect(ada.data.deleteNote).toHaveBeenCalledTimes(1) // the waiting one is dropped
})

it('clears a failure, and its Try again, when someone else signs in with no signing out between', async () => {
  const { grace, library, toGrace } = await adaThenGrace()
  library.getState().report({ message: 'x', retry: null })
  toGrace()
  await settle()
  expect(shown(library)).toEqual(HERS)
  expect(grace.data.putArticle).not.toHaveBeenCalled()
})

it('does nothing on a Try again kept from the person before', async () => {
  const { ada, grace, library, toGrace } = await adaThenGrace()
  ada.data.putArticle.mockRejectedValueOnce(denied())
  library.getState().saveArticle(article('secret'), VIEW)
  await settle()
  const retry = library.getState().problem!.retry!
  toGrace()
  await settle()
  retry()
  await settle()
  expect(shown(library)).toEqual(HERS)
  expect(grace.data.putArticle).not.toHaveBeenCalled()
})

it('keeps nothing for an address until it is confirmed, then loads the lists', async () => {
  const { data } = fakeData([article('a')])
  const { library, signIn } = setup(data)
  signIn({ ...ADA, verified: false })
  await settle()
  expect(library.getState().articles.kind).toBe('off')
  expect(data.articles).not.toHaveBeenCalled()

  signIn(ADA)
  await settle()
  expect(items(library.getState().articles)).toHaveLength(1)
})
