import { describe, expect, it } from 'vitest'
import { accountErrorCode, accountErrorMessage, isWrongPassword, LimitError } from './errors'

/** An error shaped like Firebase's: a code, and a message that ends with it. */
const firebaseError = (code: string, message = `Firebase: Error (${code}).`) =>
  Object.assign(new Error(message), { code })

describe('account error messages', () => {
  it('reads the code of an error from Firebase and of nothing else', () => {
    expect(accountErrorCode(firebaseError('auth/invalid-email'))).toBe('auth/invalid-email')
    expect(accountErrorCode(new TypeError('Failed to fetch'))).toBeNull()
    expect(accountErrorCode({ code: 404 })).toBeNull()
    expect(accountErrorCode(null)).toBeNull()
  })

  it('gives one answer for an unknown email and a wrong password, so neither is given away', () => {
    const answers = ['auth/invalid-credential', 'auth/wrong-password', 'auth/user-not-found'].map(
      (code) => accountErrorMessage(firebaseError(code)),
    )
    expect(new Set(answers).size).toBe(1)
    expect(answers[0]).toBe("The email address or password isn't right.")
    expect(isWrongPassword(firebaseError('auth/invalid-credential'))).toBe(true)
    expect(isWrongPassword(firebaseError('auth/too-many-requests'))).toBe(false)
  })

  it("lists a project's password rules from Firebase's message", () => {
    const error = firebaseError(
      'auth/password-does-not-meet-requirements',
      'Firebase: Missing password requirements: [Password must contain at least 8 characters, Password must contain a numeric character] (auth/password-does-not-meet-requirements).',
    )
    expect(accountErrorMessage(error)).toBe(
      'Choose another password. Password must contain at least 8 characters. Password must contain a numeric character.',
    )
  })

  it('says which limit was reached, and what to do', () => {
    expect(accountErrorMessage(new LimitError('notes'))).toMatch(/up to 200 notes. Delete/)
    expect(accountErrorMessage(new LimitError('writes'))).toMatch(/tomorrow/)
  })

  it('names the code of an error it has no words for, and says something for any other error', () => {
    expect(accountErrorMessage(firebaseError('auth/internal-error'))).toBe(
      'Something went wrong with the account service (auth/internal-error). Try again.',
    )
    expect(accountErrorMessage(new TypeError('Failed to fetch'))).toBe(
      'Something went wrong. Try again.',
    )
  })
})
