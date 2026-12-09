import { useState, type ReactNode } from 'react'
import { accountErrorCode, accountErrorMessage } from '../account/errors'
import { useAccountStore } from '../account/store'
import { SignedIn, SignInForms } from './AccountForms'
import { Dialog } from './Dialog'
import { PersonIcon } from './icons'
import { Tabs } from './Tabs'

type AccountTab = 'saved' | 'notes' | 'account'

const TABS = [
  { id: 'saved', label: 'Saved articles' },
  { id: 'notes', label: 'Notepad' },
  { id: 'account', label: 'Account' },
] as const satisfies readonly { id: AccountTab; label: string }[]

/** The account button in the top bar, and the dialog it opens. */
export function AccountMenu() {
  const [open, setOpen] = useState(false)
  // Chosen on first opening (the Account tab, unless signed in); then the last one shown.
  const [tab, setTab] = useState<AccountTab | null>(null)
  const email = useAccountStore((s) => (s.status.kind === 'signed-in' ? s.status.user.email : null))

  return (
    <div className="account-menu panel">
      <button
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={email ? `Account: signed in as ${email}` : 'Account'}
        title={email ? `Signed in as ${email}` : 'Account'}
        data-signed-in={email !== null}
        onClick={() => {
          useAccountStore.getState().start()
          setTab((t) => t ?? (email ? 'saved' : 'account'))
          setOpen(true)
        }}
      >
        <PersonIcon />
      </button>
      {open && tab && (
        <Dialog title="My PhiloTerra" onClose={() => setOpen(false)} className="account-dialog">
          <Tabs label="My PhiloTerra" tabs={TABS} selected={tab} onSelect={setTab}>
            {tab === 'saved' && (
              <ComingSoon onSignIn={() => setTab('account')}>
                Keep the Wikipedia articles you come across, to read later on any device you sign in
                on. Saving articles is on its way.
              </ComingSoon>
            )}
            {tab === 'notes' && (
              <ComingSoon onSignIn={() => setTab('account')}>
                Jot down notes as you explore, kept with your account on every device you sign in
                on. The notepad is on its way.
              </ComingSoon>
            )}
            {tab === 'account' && <AccountTab />}
          </Tabs>
        </Dialog>
      )}
    </div>
  )
}

/** A tab that isn't built yet: what it will do, and a way to sign in meanwhile. */
function ComingSoon({ onSignIn, children }: { onSignIn: () => void; children: ReactNode }) {
  const signedIn = useAccountStore((s) => s.status.kind === 'signed-in')
  return (
    <>
      <p>{children}</p>
      {!signedIn && (
        <>
          <p className="muted small">It will need an account, which is free.</p>
          <button className="account-button" onClick={onSignIn}>
            Sign in or create an account
          </button>
        </>
      )}
    </>
  )
}

function AccountTab() {
  const status = useAccountStore((s) => s.status)
  const start = useAccountStore((s) => s.start)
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
      return <p className="muted small">Loading…</p>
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
          {notice && (
            <p className="small" role="status">
              {notice}
            </p>
          )}
          <SignInForms service={status.service} />
        </>
      )
    case 'signed-in':
      return <SignedIn user={status.user} service={status.service} onDone={setNotice} />
  }
}
