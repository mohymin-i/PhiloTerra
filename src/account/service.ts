/**
 * What the app needs from an account service, so the sign-in provider
 * (Firebase today, `firebase.ts`) stays behind one small adapter that a
 * native build or a test can replace.
 */

/** A signed-in person, as the app sees them. */
export interface AccountUser {
  /** The provider's stable id: the key for anything kept with the account. */
  id: string
  email: string
}

export interface AccountService {
  /**
   * Calls `onChange` with the person signed in on this device (or null) once
   * the saved session has been read, and again whenever it changes. Returns
   * a function that stops watching.
   */
  watch(onChange: (user: AccountUser | null) => void, onError: (error: unknown) => void): () => void
  /** Creates an account and signs in to it. */
  signUp(email: string, password: string): Promise<void>
  signIn(email: string, password: string): Promise<void>
  signOut(): Promise<void>
  /** Emails a link to choose a new password. Succeeds whether or not the address has an account. */
  sendPasswordReset(email: string): Promise<void>
  /** Deletes the signed-in account, after checking its password again. */
  deleteAccount(password: string): Promise<void>
}
