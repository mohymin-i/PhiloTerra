/**
 * Who is signed in on this device. Accounts are optional: the app works the
 * same without one, and the sign-in code (Firebase) downloads only when
 * someone opens the Account dialog, or on start-up if they were signed in.
 */
import { create } from 'zustand'
import { afterStartup } from '../lib/idle'
import { readJson, writeJson } from '../lib/storage'
import { APP_CHECK_SITE_KEY, FIREBASE_CONFIG } from './config'
import type { AccountService, AccountUser } from './service'

export type AccountStatus =
  /** This copy of the app has no account project set up. */
  | { kind: 'unavailable' }
  /** The sign-in code hasn't been asked for yet. */
  | { kind: 'idle' }
  | { kind: 'loading' }
  /** The sign-in code or the saved session couldn't be loaded; `start` tries again. */
  | { kind: 'failed'; error: unknown }
  | { kind: 'signed-out'; service: AccountService }
  | { kind: 'signed-in'; user: AccountUser; service: AccountService }

/** Someone signed in whose address is confirmed, so things can be kept for them. */
export const canKeep = (s: AccountStore): boolean =>
  s.status.kind === 'signed-in' && s.status.user.verified

export interface AccountStore {
  status: AccountStatus
  /** Loads the sign-in code and reads the saved session; does nothing unless idle or failed. */
  start: () => void
}

/** Whether someone was signed in here last time, so their session is restored on start-up. */
const SIGNED_IN_KEY = 'philoterra.signedIn.v1'

/** `load` gives the account service, or is null where accounts aren't set up. */
export function createAccountStore(load: (() => Promise<AccountService>) | null) {
  // Kept once loaded: Firebase can be set up only once per page.
  let service: Promise<AccountService> | null = null
  let stopWatching: (() => void) | null = null

  return create<AccountStore>((set, get) => ({
    status: load ? { kind: 'idle' } : { kind: 'unavailable' },
    start: () => {
      const { kind } = get().status
      if (!load || (kind !== 'idle' && kind !== 'failed')) return
      set({ status: { kind: 'loading' } })
      const fail = (error: unknown) => {
        console.warn('PhiloTerra: accounts are unavailable', error)
        set({ status: { kind: 'failed', error } })
      }
      service ??= load().catch((error: unknown) => {
        service = null // so Try again downloads it afresh
        throw error
      })
      service.then((s) => {
        stopWatching?.()
        stopWatching = s.watch((user) => {
          writeJson(SIGNED_IN_KEY, user !== null)
          set({
            status: user
              ? { kind: 'signed-in', user, service: s }
              : { kind: 'signed-out', service: s },
          })
        }, fail)
      }, fail)
    },
  }))
}

const config = FIREBASE_CONFIG
export const useAccountStore = createAccountStore(
  config
    ? () => import('./firebase').then((m) => m.connectFirebase(config, APP_CHECK_SITE_KEY))
    : null,
)

/**
 * Restores the session of someone who was signed in here, once the app is
 * idle after start-up. Returns a function that cancels it if not yet begun.
 */
export function resumeAccount(store = useAccountStore): () => void {
  if (readJson<unknown>(SIGNED_IN_KEY, false) !== true) return () => {}
  return afterStartup(() => store.getState().start())
}
