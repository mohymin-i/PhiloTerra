import { useState } from 'react'
import { useAccountDialog, type AccountTab } from '../account/dialog'
import { useLastDefined } from '../lib/useLastDefined'
import { accountErrorCode, accountErrorMessage } from '../account/errors'
import { useAccountStore } from '../account/store'
import { SignedIn, SignInForms } from './AccountForms'
import { LibraryProblemNote } from './AccountParts'
import { Dialog } from './Dialog'
import { PersonIcon } from './icons'
import { NotepadTab } from './NotepadTab'
import { SavedArticlesTab } from './SavedArticlesTab'
import { Tabs } from './Tabs'
import { Skeleton } from './ui'

const TABS = [
  { id: 'saved', label: 'Saved articles' },
  { id: 'notes', label: 'Notepad' },
  { id: 'account', label: 'Account' },
] as const satisfies readonly { id: AccountTab; label: string }[]

/**
 * The account button in the top bar, and the dialog it opens (also opened by
 * a Save button that needs a sign-in, through `useAccountDialog`).
 */
export function AccountMenu() {
  const tab = useAccountDialog((s) => s.tab)
  // What was on show stays while the dialog closes.
  const shown = useLastDefined(tab ?? undefined) ?? 'account'
  const { open, show, close } = useAccountDialog.getState()
  const email = useAccountStore((s) => (s.status.kind === 'signed-in' ? s.status.user.email : null))

  return (
    <div className="account-menu panel">
      <button
        aria-haspopup="dialog"
        aria-expanded={tab !== null}
        aria-label={email ? `Account: signed in as ${email}` : 'Account'}
        title={email ? `Signed in as ${email}` : 'Account'}
        data-signed-in={email !== null}
        onClick={() => open()}
      >
        <PersonIcon />
      </button>
      <Dialog open={tab !== null} title="My PhiloTerra" onClose={close} className="account-dialog">
        <Tabs label="My PhiloTerra" tabs={TABS} selected={shown} onSelect={show}>
          <LibraryProblemNote className="account-problem small" />
          {shown === 'saved' && <SavedArticlesTab />}
          {shown === 'notes' && <NotepadTab />}
          {shown === 'account' && <AccountTab />}
        </Tabs>
      </Dialog>
    </div>
  )
}

/** Above the map while the dialog is closed: a change to saved articles or notes that wasn't stored. */
export function AccountProblem() {
  const closed = useAccountDialog((s) => s.tab === null)
  return closed ? <LibraryProblemNote className="map-status panel" /> : null
}

function AccountTab() {
  const status = useAccountStore((s) => s.status)
  const start = useAccountStore((s) => s.start)
  const reason = useAccountDialog((s) => s.reason)
  // What just happened (signed out, deleted), shown over the sign-in form that follows.
  const [notice, setNotice] = useState<string | null>(null)

  switch (status.kind) {
    case 'unavailable':
      return (
        <>
          <p>Accounts aren't set up in this copy of PhiloTerra.</p>
          {import.meta.env.DEV && (
            <p className="muted small">
              To set them up, put a Firebase project's web config in src/account/config.ts, as
              README's "Accounts" section describes.
            </p>
          )}
        </>
      )
    case 'idle':
    case 'loading':
      return <Skeleton />
    case 'failed':
      return (
        <p className="muted small" role="alert">
          {accountErrorCode(status.error)
            ? accountErrorMessage(status.error)
            : "Couldn't load accounts. Check your connection."}{' '}
          <button className="link-button" onClick={start}>
            Try again
          </button>
        </p>
      )
    case 'signed-out':
      return (
        <>
          {notice ? (
            <p className="small" role="status">
              {notice}
            </p>
          ) : (
            reason && <p className="small">{reason}</p>
          )}
          <SignInForms service={status.service} />
        </>
      )
    case 'signed-in':
      return <SignedIn user={status.user} service={status.service} onDone={setNotice} />
  }
}
