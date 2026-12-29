import { useId, useState, type FormEvent, type ReactNode } from 'react'
import { accountErrorMessage, isWrongPassword } from '../account/errors'
import type { AccountService, AccountUser } from '../account/service'
import { DialogSection } from './Dialog'
import { StatusSlot } from './ui'

/** Firebase's shortest password, unless the project sets stricter rules (then it says so). */
const MIN_PASSWORD = 6

/** An account action's progress and, if it failed, what went wrong in plain words. */
function useAction() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function run(
    action: () => Promise<void>,
    message: (error: unknown) => string = accountErrorMessage,
  ): Promise<boolean> {
    setBusy(true)
    setError(null)
    try {
      await action()
      return true
    } catch (e) {
      console.warn('PhiloTerra: an account action failed', e)
      setError(message(e))
      return false
    } finally {
      setBusy(false)
    }
  }
  return { busy, error, run, clearError: () => setError(null) }
}

/** Calls `submit` instead of letting the browser send the form. */
const onSubmit = (submit: () => void) => (e: FormEvent) => {
  e.preventDefault()
  submit()
}

function Problem({ children }: { children: ReactNode }) {
  return children ? (
    <p className="setting-problem small" role="alert">
      {children}
    </p>
  ) : null
}

function EmailField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <label className="field">
      <span>Email address</span>
      <input
        type="email"
        name="email"
        // "username" lets password managers pair the address with its password.
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        required
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  )
}

function PasswordField({
  value,
  onChange,
  isNew = false,
}: {
  value: string
  onChange: (v: string) => void
  /** Choosing a password (at sign-up) rather than giving one. */
  isNew?: boolean
}) {
  const [shown, setShown] = useState(false)
  const hintId = useId()
  return (
    <div className="password-field">
      <label className="field">
        <span>Password</span>
        <input
          type={shown ? 'text' : 'password'}
          name="password"
          autoComplete={isNew ? 'new-password' : 'current-password'}
          autoCapitalize="none"
          spellCheck={false}
          required
          minLength={isNew ? MIN_PASSWORD : undefined}
          aria-describedby={isNew ? hintId : undefined}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      </label>
      {isNew && (
        <span id={hintId} className="muted small">
          At least {MIN_PASSWORD} characters.
        </span>
      )}
      <label className="check small">
        <input type="checkbox" checked={shown} onChange={(e) => setShown(e.target.checked)} />
        Show password
      </label>
    </div>
  )
}

type Mode = 'sign-in' | 'sign-up' | 'reset'

/** Sign in, create an account, or ask for a link to reset a forgotten password. */
export function SignInForms({ service }: { service: AccountService }) {
  const [mode, setMode] = useState<Mode>('sign-in')
  // Kept across the three, so switching doesn't make anyone type it again.
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const { busy, error, run, clearError } = useAction()
  const [resetSentTo, setResetSentTo] = useState<string | null>(null)
  const [signedUpAs, setSignedUpAs] = useState<string | null>(null)

  const address = email.trim()
  const switchTo = (next: Mode) => {
    setMode(next)
    clearError()
    setResetSentTo(null)
    setSignedUpAs(null)
  }
  const link = (to: Mode, text: string) => (
    <button type="button" className="link-button" onClick={() => switchTo(to)}>
      {text}
    </button>
  )

  if (mode === 'reset') {
    return (
      <form
        className="account-form"
        onSubmit={onSubmit(async () => {
          if (await run(() => service.sendPasswordReset(address))) setResetSentTo(address)
        })}
      >
        <h3>Reset your password</h3>
        <p className="small">We'll email you a link to choose a new password.</p>
        <EmailField value={email} onChange={setEmail} />
        <Problem>{error}</Problem>
        <StatusSlot>
          {resetSentTo && (
            <p className="small">
              If {resetSentTo} has an account, a link to reset its password is on its way. It can
              take a few minutes, and may land in your spam folder.
            </p>
          )}
        </StatusSlot>
        <button type="submit" className="primary" disabled={busy}>
          {busy ? 'Sending…' : 'Email me a link'}
        </button>
        <p className="small">{link('sign-in', 'Back to sign in')}</p>
      </form>
    )
  }

  const signingUp = mode === 'sign-up'
  const [action, working] = signingUp
    ? ['Create account', 'Creating your account…']
    : ['Sign in', 'Signing in…']
  return (
    <form
      className="account-form"
      onSubmit={onSubmit(() => {
        if (signingUp) {
          void run(() => service.signUp(address, password)).then((sent) => {
            if (!sent) return
            switchTo('sign-in')
            setSignedUpAs(address)
          })
        } else void run(() => service.signIn(address, password))
      })}
    >
      <h3>{signingUp ? 'Create an account' : 'Sign in'}</h3>
      <p className="small">
        {signingUp
          ? 'Your account keeps your saved articles and notes, on every device you sign in on.'
          : 'Sign in to keep your saved articles and notes, on every device you use.'}{' '}
        PhiloTerra works the same without one.
      </p>
      {/* The same whether or not the address had an account: only its owner may know. */}
      <StatusSlot>
        {signedUpAs && (
          <p className="small">
            We've emailed {signedUpAs}. Open the link in it to confirm the address, then sign in
            here. If you already had an account, the link lets you choose a new password for it
            instead. It can take a few minutes, and may land in your spam folder.
          </p>
        )}
      </StatusSlot>
      <EmailField value={email} onChange={setEmail} />
      <PasswordField value={password} onChange={setPassword} isNew={signingUp} />
      <Problem>{error}</Problem>
      <button type="submit" className="primary" disabled={busy}>
        {busy ? working : action}
      </button>
      {signingUp ? (
        <>
          <p className="muted small">
            Google's Firebase runs sign-in for PhiloTerra and keeps your email address, which is
            used only to confirm it is yours, to sign you in and to reset your password.
          </p>
          <p className="small">Already have an account? {link('sign-in', 'Sign in')}</p>
        </>
      ) : (
        <>
          <p className="small">{link('reset', 'Forgot your password?')}</p>
          <p className="small">New here? {link('sign-up', 'Create an account')}</p>
        </>
      )}
    </form>
  )
}

/** The signed-in person's account: signing out, changing the password, deleting it. */
export function SignedIn({
  user,
  service,
  onDone,
}: {
  user: AccountUser
  service: AccountService
  /** Says what happened once signed out or deleted, as this view then goes away. */
  onDone: (notice: string) => void
}) {
  const signOut = useAction()
  const reset = useAction()
  const [resetSent, setResetSent] = useState(false)
  const [deleting, setDeleting] = useState(false)

  return (
    <>
      {!user.verified && <ConfirmAddress user={user} service={service} />}
      <DialogSection title="Signed in">
        <p>
          Signed in as <strong className="account-email">{user.email}</strong>.
        </p>
        <Problem>{signOut.error}</Problem>
        <button
          className="account-button"
          disabled={signOut.busy}
          onClick={async () => {
            if (await signOut.run(() => service.signOut())) onDone('You have signed out.')
          }}
        >
          {signOut.busy ? 'Signing out…' : 'Sign out'}
        </button>
      </DialogSection>
      <DialogSection title="Password">
        <p className="small">
          To change your password, we'll email you a link to choose a new one.
        </p>
        <Problem>{reset.error}</Problem>
        <StatusSlot>
          {resetSent && (
            <p className="small">
              The link is on its way to {user.email}. It can take a few minutes, and may land in
              your spam folder.
            </p>
          )}
        </StatusSlot>
        <button
          className="account-button"
          disabled={reset.busy}
          onClick={async () => {
            setResetSent(false)
            if (await reset.run(() => service.sendPasswordReset(user.email))) setResetSent(true)
          }}
        >
          {reset.busy ? 'Sending…' : 'Email me a link'}
        </button>
      </DialogSection>
      <DialogSection title="Delete account">
        {deleting ? (
          <DeleteAccount
            service={service}
            onCancel={() => setDeleting(false)}
            onDeleted={() => onDone('Your account has been deleted.')}
          />
        ) : (
          <>
            <p className="small">Deletes your account and everything kept with it.</p>
            <button className="account-button" onClick={() => setDeleting(true)}>
              Delete my account…
            </button>
          </>
        )}
      </DialogSection>
    </>
  )
}

/** Asks someone signed in to confirm their address, before anything is kept for them. */
function ConfirmAddress({ user, service }: { user: AccountUser; service: AccountService }) {
  const check = useAction()
  const send = useAction()
  const [said, setSaid] = useState<string | null>(null)
  return (
    <DialogSection title="Confirm your email address">
      <p className="small">
        Open the link we emailed to <strong className="account-email">{user.email}</strong>. Once
        the address is confirmed, you can save articles and notes.
      </p>
      <Problem>{check.error ?? send.error}</Problem>
      <StatusSlot>{said && <p className="small">{said}</p>}</StatusSlot>
      <div className="account-actions">
        <button
          className="primary"
          disabled={check.busy}
          onClick={async () => {
            setSaid(null)
            // Once it is confirmed, this section goes away.
            await check.run(async () => {
              if (!(await service.checkVerified()))
                setSaid("The address isn't confirmed yet. Open the link in the email first.")
            })
          }}
        >
          {check.busy ? 'Checking…' : "I've confirmed it"}
        </button>
        <button
          disabled={send.busy}
          onClick={async () => {
            setSaid(null)
            if (await send.run(() => service.sendVerification()))
              setSaid('A new link is on its way. It may land in your spam folder.')
          }}
        >
          {send.busy ? 'Sending…' : 'Email me the link again'}
        </button>
      </div>
    </DialogSection>
  )
}

function DeleteAccount({
  service,
  onCancel,
  onDeleted,
}: {
  service: AccountService
  onCancel: () => void
  onDeleted: () => void
}) {
  const [password, setPassword] = useState('')
  const { busy, error, run } = useAction()
  return (
    <form
      className="account-form"
      onSubmit={onSubmit(async () => {
        const deleted = await run(
          () => service.deleteAccount(password),
          (e) => (isWrongPassword(e) ? "That password isn't right." : accountErrorMessage(e)),
        )
        if (deleted) onDeleted()
      })}
    >
      <p className="small">
        This deletes your account and everything kept with it, for good. It can't be undone. Enter
        your password to confirm.
      </p>
      <PasswordField value={password} onChange={setPassword} />
      <Problem>{error}</Problem>
      <div className="account-actions">
        <button type="submit" className="danger" disabled={busy}>
          {busy ? 'Deleting…' : 'Delete my account'}
        </button>
        <button type="button" onClick={onCancel} disabled={busy}>
          Cancel
        </button>
      </div>
    </form>
  )
}
