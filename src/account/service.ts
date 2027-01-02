/**
 * What the app needs from an account service, so the provider (Firebase
 * today: `firebase.ts`, with `firestore.ts` for what's kept) stays behind one
 * small adapter that a native build or a test can replace.
 */

/** A signed-in person, as the app sees them. */
export interface AccountUser {
  /** The provider's stable id: the key for anything kept with the account. */
  id: string
  email: string
  /**
   * Whether they have shown the address is theirs, by the link emailed to
   * it. Nothing is kept for them before that: anyone can type any address.
   */
  verified: boolean
}

export interface AccountService {
  /**
   * Calls `onChange` with the person signed in on this device (or null) once
   * the saved session has been read, and again whenever it changes. Returns
   * a function that stops watching.
   */
  watch(onChange: (user: AccountUser | null) => void, onError: (error: unknown) => void): () => void
  /**
   * Asks for an account, and emails a link to confirm the address, to sign in
   * after. Where the address has an account, its owner is emailed a link to
   * reset the password instead, and this succeeds all the same, so as not to
   * tell whoever asks who has an account.
   */
  signUp(email: string, password: string): Promise<void>
  signIn(email: string, password: string): Promise<void>
  signOut(): Promise<void>
  /** Emails the signed-in person the link to confirm their address again. */
  sendVerification(): Promise<void>
  /** Whether the signed-in person has confirmed their address by now; `onChange` hears of it too. */
  checkVerified(): Promise<boolean>
  /** Emails a link to choose a new password. Succeeds whether or not the address has an account. */
  sendPasswordReset(email: string): Promise<void>
  /** Deletes the signed-in account and everything kept with it, after checking its password again. */
  deleteAccount(password: string): Promise<void>
  /** What the signed-in person keeps: their saved articles and notes. */
  data(user: AccountUser): Promise<AccountData>
}

/** Where and when something was kept: a view to go back to. */
export interface SavedView {
  /** The view as a URL hash (src/state/url.ts): map, place, moment and layers. */
  hash: string
  /** The chosen place's name, or null if none was chosen or it had no name yet. */
  place: string | null
  year: number
}

/** A Wikipedia article kept to read later. */
export interface SavedArticle {
  /** Stable per article (`wikipediaArticleId`, `wikidataArticleId`), so saving it again keeps one. */
  id: string
  title: string
  url: string
  description: string | null
  thumbnail: string | null
  view: SavedView
  /** When it was saved, in ms since 1970. */
  savedAt: number
}

/** A note from the notepad, with the view it was started at. */
export interface Note {
  id: string
  text: string
  view: SavedView
  /** In ms since 1970. */
  createdAt: number
  updatedAt: number
}

/** The signed-in person's saved articles and notes, where the provider keeps them. */
export interface AccountData {
  articles(): Promise<SavedArticle[]>
  /** Adds the article, or replaces the one with its id. */
  putArticle(article: SavedArticle): Promise<void>
  deleteArticle(id: string): Promise<void>
  notes(): Promise<Note[]>
  /** Adds the note, or replaces the one with its id. */
  putNote(note: Note): Promise<void>
  deleteNote(id: string): Promise<void>
}
