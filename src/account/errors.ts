/**
 * Plain words for what went wrong with an account action. Firebase's errors
 * carry a code: "auth/invalid-email" from sign-in, "permission-denied" from
 * Firestore. This reads it without importing Firebase, so the main bundle
 * stays without the SDK.
 */
import { MOST } from './records'

/** Codes for a person having reached one of the limits in MOST. */
export const LIMIT_CODES = {
  articles: 'philoterra/too-many-articles',
  notes: 'philoterra/too-many-notes',
  writes: 'philoterra/too-many-changes',
} as const satisfies Record<keyof typeof MOST, string>

export class LimitError extends Error {
  readonly code: string
  constructor(limit: keyof typeof MOST) {
    super(`The limit of ${MOST[limit]} ${limit} is reached.`)
    this.code = LIMIT_CODES[limit]
  }
}

/** Firebase's code for an error, or null for any other error. */
export function accountErrorCode(error: unknown): string | null {
  if (typeof error !== 'object' || error === null || !('code' in error)) return null
  return typeof error.code === 'string' ? error.code : null
}

const WRONG_PASSWORD = "The email address or password isn't right."
const SETUP = "This app's account service isn't set up correctly, so accounts can't be used yet."
const OFFLINE = "Couldn't reach the account service. Check your connection and try again."
const LIMIT = "The account service's free daily limit has been reached. Try again tomorrow."
const DATABASE = "This app's account database isn't set up correctly, so nothing can be kept yet."

const MESSAGES: Record<string, string> = {
  'auth/invalid-email': "That isn't an email address. Check it for typos.",
  'auth/missing-email': 'Enter your email address.',
  'auth/missing-password': 'Enter your password.',
  'auth/weak-password': 'Choose a longer password, of at least 6 characters.',
  // Firebase gives the same answer for an unknown email and a wrong password, so neither is given away.
  'auth/invalid-credential': WRONG_PASSWORD,
  'auth/invalid-login-credentials': WRONG_PASSWORD,
  'auth/wrong-password': WRONG_PASSWORD,
  'auth/user-not-found': WRONG_PASSWORD,
  'auth/user-mismatch': WRONG_PASSWORD,
  'auth/too-many-requests': 'Too many tries in a short time. Wait a few minutes, then try again.',
  'auth/network-request-failed': OFFLINE,
  'auth/user-disabled': 'This account has been switched off.',
  'auth/user-token-expired': 'You have been signed out. Sign in again to go on.',
  'auth/requires-recent-login': 'For your safety, sign out and in again, then try once more.',
  'auth/quota-exceeded': LIMIT,
  'auth/operation-not-allowed': SETUP,
  'auth/invalid-api-key': SETUP,
  'auth/api-key-not-valid.-please-pass-a-valid-api-key.': SETUP,
  'auth/configuration-not-found': SETUP,
  'auth/project-not-found': SETUP,
  'auth/unauthorized-domain': "This website isn't allowed to use the account service.",
  // Firestore's codes, for saved articles and notes.
  unavailable: OFFLINE,
  'deadline-exceeded': OFFLINE,
  'resource-exhausted': LIMIT,
  unauthenticated: 'You have been signed out. Sign in again to go on.',
  // Rules not published, or no database made yet (README, "Accounts").
  'permission-denied': DATABASE,
  'not-found': DATABASE,
  'failed-precondition': DATABASE,
  // Two devices kept changing the same thing at once.
  aborted: 'Something else was being saved at the same time. Try again.',
  // PhiloTerra's own limits per person (firestore.ts).
  [LIMIT_CODES.articles]: `You can keep up to ${MOST.articles} articles. Remove some you no longer need first.`,
  [LIMIT_CODES.notes]: `You can keep up to ${MOST.notes} notes. Delete some you no longer need first.`,
  [LIMIT_CODES.writes]:
    'You have made as many changes as one account can in a day. Try again tomorrow.',
}

/** A password that isn't the account's, when the email address is already known. */
export function isWrongPassword(error: unknown): boolean {
  return MESSAGES[accountErrorCode(error) ?? ''] === WRONG_PASSWORD
}

/** The words for a Firebase error, or '' for any other, where a Try again button says enough. */
export function accountErrorDetail(error: unknown): string {
  return accountErrorCode(error) ? accountErrorMessage(error) : ''
}

export function accountErrorMessage(error: unknown): string {
  const code = accountErrorCode(error)
  if (code === 'auth/password-does-not-meet-requirements') return passwordRules(error)
  if (code && code in MESSAGES) return MESSAGES[code]
  return code
    ? `Something went wrong with the account service (${code}). Try again.`
    : 'Something went wrong. Try again.'
}

/**
 * A project's password rules, which Firebase lists in brackets in its
 * message: "Missing password requirements: [Password must contain at least
 * 8 characters, Password must contain a numeric character]".
 */
function passwordRules(error: unknown): string {
  const message = error instanceof Error ? error.message : ''
  const rules = /\[(.+)\]/.exec(message)?.[1]
  if (!rules) return "The password doesn't meet this app's rules. Try a longer one."
  return `Choose another password. ${rules
    .split(/,\s*/)
    .map((r) => r.replace(/\.$/, ''))
    .join('. ')}.`
}
