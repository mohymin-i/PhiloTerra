/** Pieces shared by the account dialog's Saved articles and Notepad tabs. */
import type { ReactNode } from 'react'
import { useAccountDialog } from '../account/dialog'
import { accountErrorDetail } from '../account/errors'
import { goToView, useLibrary, viewLabel, type Listing } from '../account/library'
import type { SavedView } from '../account/service'
import { useAccountStore } from '../account/store'
import { Skeleton } from './ui'

/** A tab that needs an account, without one (or its address not yet confirmed): what it does, and the way to it. */
export function SignInPrompt({ children }: { children: ReactNode }) {
  const show = useAccountDialog((s) => s.show)
  const signedIn = useAccountStore((s) => s.status.kind === 'signed-in')
  return (
    <>
      <p>{children}</p>
      <p className="muted small">
        {signedIn
          ? 'Your email address has to be confirmed first.'
          : 'It needs an account, which is free.'}
      </p>
      <button className="account-button" onClick={() => show('account')}>
        {signedIn ? 'Confirm your email address' : 'Sign in or create an account'}
      </button>
    </>
  )
}

/** A list on its way, or why it didn't come, with Try again. */
export function ListingStatus({ listing, what }: { listing: Listing<unknown>; what: string }) {
  const reload = useLibrary((s) => s.reload)
  if (listing.kind !== 'failed') return <Skeleton lines={3} />
  return (
    <p className="muted small" role="alert">
      Couldn't load your {what}. {accountErrorDetail(listing.error)}{' '}
      <button className="link-button" onClick={reload}>
        Try again
      </button>
    </p>
  )
}

/** A change to saved articles or notes that couldn't be stored, with Try again. */
export function LibraryProblemNote({ className }: { className: string }) {
  const problem = useLibrary((s) => s.problem)
  const dismiss = useLibrary((s) => s.dismiss)
  if (!problem) return null
  const { retry } = problem
  return (
    <div className={className} role="alert">
      {problem.message}{' '}
      {retry && (
        <button
          className="link-button"
          onClick={() => {
            dismiss()
            retry()
          }}
        >
          Try again
        </button>
      )}{' '}
      <button className="link-button" onClick={dismiss}>
        OK
      </button>
    </div>
  )
}

/** Where something was kept, taking the map back there. */
export function ViewLink({ view }: { view: SavedView }) {
  const close = useAccountDialog((s) => s.close)
  const label = viewLabel(view)
  return (
    <button
      className="link-button"
      aria-label={`Go to ${label}`}
      onClick={() => {
        goToView(view)
        close()
      }}
    >
      {label}
    </button>
  )
}
