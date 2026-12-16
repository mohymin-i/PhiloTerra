/**
 * The account dialog's state, so anything can open it: the top-bar button,
 * or a Save button that needs a sign-in first.
 */
import { create } from 'zustand'
import { useAccountStore } from './store'

export type AccountTab = 'saved' | 'notes' | 'account'

interface AccountDialog {
  /** The tab on show, or null while the dialog is closed. */
  tab: AccountTab | null
  /** The tab shown last, opened again next time. */
  last: AccountTab | null
  /** Why it was opened, when something asked for a sign-in ("Sign in to save articles."). */
  reason: string | null
  /** Opens on `tab`, else the last tab, else Saved articles when signed in or Account if not. */
  open: (tab?: AccountTab, reason?: string) => void
  show: (tab: AccountTab) => void
  close: () => void
}

export const useAccountDialog = create<AccountDialog>((set, get) => ({
  tab: null,
  last: null,
  reason: null,
  open: (tab, reason) => {
    const account = useAccountStore.getState()
    account.start()
    const signedIn = account.status.kind === 'signed-in'
    const shown = tab ?? get().last ?? (signedIn ? 'saved' : 'account')
    set({ tab: shown, last: shown, reason: reason ?? null })
  },
  show: (tab) => set({ tab, last: tab }),
  close: () => set({ tab: null, reason: null }),
}))
