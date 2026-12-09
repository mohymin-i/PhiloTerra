/**
 * The signed-in person's saved articles and notes: loaded once they sign in,
 * forgotten when they sign out. Changes show at once and are stored in the
 * background, in order per article or note; a change that can't be stored
 * is undone (a note's text stays on screen) and reported, with Try again.
 */
import { create, type StoreApi, type UseBoundStore } from 'zustand'
import { useAppStore } from '../state/store'
import { targetFromHash, writeUrlState } from '../state/url'
import { formatYear } from '../time/time'
import { accountErrorDetail } from './errors'
import { fitArticle, fitView, newNoteId } from './records'
import type { AccountData, Note, SavedArticle, SavedView } from './service'
import { useAccountStore, type AccountStatus, type AccountStore } from './store'

export type Listing<T> =
  /** No one is signed in. */
  | { kind: 'off' }
  | { kind: 'loading' }
  | { kind: 'failed'; error: unknown }
  | { kind: 'ready'; items: T[] }

/** A change that couldn't be stored, said where its own button can't say it. */
export interface LibraryProblem {
  message: string
  retry: (() => void) | null
}

/** An article as a panel offers it; the view and time are added when it's saved. */
export type ArticleToSave = Omit<SavedArticle, 'view' | 'savedAt'>

export interface LibraryStore {
  articles: Listing<SavedArticle>
  notes: Listing<Note>
  problem: LibraryProblem | null
  /** Loads again whatever failed to load. */
  reload: () => void
  /** Saves an article with the view it was saved at (once the list has loaded). */
  saveArticle: (article: ArticleToSave, view: SavedView) => void
  removeArticle: (id: string) => void
  /** A new, empty note at `view`, first in the list; stored once something is written in it. */
  addNote: (view: SavedView) => Note
  /** Stores a note's new text. Rejects if it can't be stored, leaving the text in the list. */
  writeNote: (id: string, text: string) => Promise<void>
  deleteNote: (id: string) => void
  /** Forgets new notes that were never written in, so never stored. */
  discardEmptyNotes: () => void
  report: (problem: LibraryProblem) => void
  dismiss: () => void
}

const OFF = { kind: 'off' } as const

export function createLibraryStore(
  account: UseBoundStore<StoreApi<AccountStore>>,
  now: () => number = Date.now,
) {
  let userId: string | null = null
  let open: (() => Promise<AccountData>) | null = null
  let opened: Promise<AccountData> | null = null
  /** The last change queued per article or note, so the next one waits for it. */
  const queues = new Map<string, Promise<void>>()
  /** New notes not yet written in, so not stored. */
  const unwritten = new Set<string>()

  function data(): Promise<AccountData> {
    if (!open) return Promise.reject(new Error('No one is signed in.'))
    opened ??= open().catch((error: unknown) => {
      opened = null // so Try again opens it afresh
      throw error
    })
    return opened
  }

  /** Runs a change after those queued before it for the same key; rejects if it fails. */
  function queue(key: string, change: (data: AccountData) => Promise<void>): Promise<void> {
    const forUser = userId
    const run = async () => {
      if (userId !== forUser) throw new Error('Signed out before the change was stored.')
      await change(await data())
    }
    // Only the order matters here: an earlier change's failure goes to whoever made it.
    const next = (queues.get(key) ?? Promise.resolve()).then(run, run)
    queues.set(key, next)
    const forget = () => {
      if (queues.get(key) === next) queues.delete(key)
    }
    next.then(forget, forget)
    return next
  }

  const store = create<LibraryStore>((set, get) => ({
    articles: OFF,
    notes: OFF,
    problem: null,
    reload: () => {
      if (get().articles.kind === 'failed') void loadArticles()
      if (get().notes.kind === 'failed') void loadNotes()
    },
    saveArticle: (article, view) => {
      const { articles } = get()
      if (articles.kind !== 'ready') return
      const previous = articles.items.find((a) => a.id === article.id)
      const saved = fitArticle({ ...article, view, savedAt: now() })
      setArticles((items) => [saved, ...items.filter((a) => a.id !== saved.id)])
      queue(`article:${saved.id}`, (d) => d.putArticle(saved)).catch((error: unknown) => {
        setArticles((items) => {
          const rest = items.filter((a) => a !== saved)
          return previous && !rest.some((a) => a.id === previous.id) ? [previous, ...rest] : rest
        })
        failed(`“${article.title}” wasn't saved.`, error, () => get().saveArticle(article, view))
      })
    },
    removeArticle: (id) => {
      const { articles } = get()
      const removed = articles.kind === 'ready' && articles.items.find((a) => a.id === id)
      if (!removed) return
      setArticles((items) => items.filter((a) => a.id !== id))
      queue(`article:${id}`, (d) => d.deleteArticle(id)).catch((error: unknown) => {
        setArticles((items) => (items.some((a) => a.id === id) ? items : [removed, ...items]))
        failed(`“${removed.title}” wasn't removed.`, error, () => get().removeArticle(id))
      })
    },
    addNote: (view) => {
      const time = now()
      const note: Note = {
        id: newNoteId(time),
        text: '',
        view: fitView(view),
        createdAt: time,
        updatedAt: time,
      }
      setNotes((items) => [note, ...items])
      unwritten.add(note.id)
      return note
    },
    writeNote: (id, text) => {
      const { notes } = get()
      const note = notes.kind === 'ready' && notes.items.find((n) => n.id === id)
      if (!note) return Promise.resolve() // deleted meanwhile
      unwritten.delete(id)
      const updated: Note = { ...note, text, updatedAt: now() }
      setNotes((items) => items.map((n) => (n.id === id ? updated : n)))
      return queue(`note:${id}`, (d) => d.putNote(updated))
    },
    deleteNote: (id) => {
      const { notes } = get()
      const deleted = notes.kind === 'ready' && notes.items.find((n) => n.id === id)
      if (!deleted) return
      setNotes((items) => items.filter((n) => n.id !== id))
      if (unwritten.delete(id)) return // never stored
      queue(`note:${id}`, (d) => d.deleteNote(id)).catch((error: unknown) => {
        setNotes((items) => (items.some((n) => n.id === id) ? items : [deleted, ...items]))
        failed("The note wasn't deleted.", error, () => get().deleteNote(id))
      })
    },
    discardEmptyNotes: () => {
      setNotes((items) => items.filter((n) => !unwritten.has(n.id)))
      unwritten.clear()
    },
    report: (problem) => set({ problem }),
    dismiss: () => set({ problem: null }),
  }))

  function setArticles(change: (items: SavedArticle[]) => SavedArticle[]) {
    const { articles } = store.getState()
    if (articles.kind === 'ready')
      store.setState({ articles: { kind: 'ready', items: change(articles.items) } })
  }
  function setNotes(change: (items: Note[]) => Note[]) {
    const { notes } = store.getState()
    if (notes.kind === 'ready')
      store.setState({ notes: { kind: 'ready', items: change(notes.items) } })
  }

  function failed(what: string, error: unknown, retry: () => void) {
    console.warn(`PhiloTerra: ${what}`, error)
    store.getState().report({ message: `${what} ${accountErrorDetail(error)}`.trim(), retry })
  }

  /** Loads a list, unless the person signs out or switches account meanwhile. */
  async function load<T>(
    name: string,
    read: (d: AccountData) => Promise<T[]>,
    show: (listing: Listing<T>) => void,
  ) {
    const forUser = userId
    const update = (listing: Listing<T>) => {
      if (userId === forUser) show(listing)
    }
    update({ kind: 'loading' })
    try {
      update({ kind: 'ready', items: await read(await data()) })
    } catch (error) {
      console.warn(`PhiloTerra: couldn't load the saved ${name}`, error)
      update({ kind: 'failed', error })
    }
  }
  const loadArticles = () =>
    load(
      'articles',
      (d) => d.articles(),
      (articles) => store.setState({ articles }),
    )
  const loadNotes = () =>
    load(
      'notes',
      (d) => d.notes(),
      (notes) => store.setState({ notes }),
    )

  /** Loads the lists of whoever signs in, and forgets them on signing out. */
  function follow(status: AccountStatus) {
    const user = status.kind === 'signed-in' ? status.user : null
    if ((user?.id ?? null) === userId) return
    userId = user?.id ?? null
    opened = null
    queues.clear()
    unwritten.clear()
    if (status.kind !== 'signed-in') {
      open = null
      store.setState({ articles: OFF, notes: OFF, problem: null })
      return
    }
    open = () => status.service.data(status.user)
    void loadArticles()
    void loadNotes()
  }
  account.subscribe((s) => follow(s.status))
  follow(account.getState().status)

  return store
}

export const useLibrary = createLibraryStore(useAccountStore)

/** The view on screen now, to keep with what is saved or written. */
export function viewNow(): SavedView {
  const s = useAppStore.getState()
  return { hash: writeUrlState(s), place: s.place?.name ?? null, year: s.year }
}

/** Takes the map back to a saved view: its place, moment and layers. */
export function goToView(view: SavedView) {
  const app = useAppStore.getState()
  app.goTo(targetFromHash(view.hash, app.view))
}

/** "Kyoto · 1582", or the moment alone where no place was chosen. */
export function viewLabel(view: SavedView): string {
  return view.place ? `${view.place} · ${formatYear(view.year)}` : formatYear(view.year)
}
