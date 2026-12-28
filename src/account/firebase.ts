/**
 * The account service on Firebase Authentication, with email and password,
 * and Cloud Firestore for what each person keeps (`firestore.ts`, loaded once
 * someone is signed in). The only modules that load Firebase; `store.ts`
 * imports this one lazily, so the SDK downloads only when someone opens
 * their account or was signed in.
 */
import { initializeApp, type FirebaseApp, type FirebaseOptions } from 'firebase/app'
import { initializeAppCheck, ReCaptchaV3Provider } from 'firebase/app-check'
import {
  browserLocalPersistence,
  createUserWithEmailAndPassword,
  deleteUser,
  EmailAuthProvider,
  indexedDBLocalPersistence,
  initializeAuth,
  inMemoryPersistence,
  onIdTokenChanged,
  reauthenticateWithCredential,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth'
import { accountErrorCode } from './errors'
import type { AccountService, AccountUser } from './service'

export function connectFirebase(
  config: FirebaseOptions,
  appCheckKey: string | null,
): AccountService {
  // initializeAuth rather than getAuth: without the popup and redirect code
  // the bundle is smaller and sign-in also works inside a native app's web
  // view, which has no popups. The session is kept in IndexedDB, or in
  // localStorage where IndexedDB is unavailable.
  const app = initializeApp(config)
  protect(app, appCheckKey)
  const auth = initializeAuth(app, {
    persistence: [indexedDBLocalPersistence, browserLocalPersistence],
  })
  // Creating an account signs in to it. Done apart, and in memory only, so that
  // the app looks the same whether or not the address had an account.
  let apart: Auth | null = null
  const signUpAuth = () => {
    if (apart) return apart
    const signUpApp = initializeApp(config, 'sign-up')
    protect(signUpApp, appCheckKey)
    return (apart = initializeAuth(signUpApp, { persistence: inMemoryPersistence }))
  }
  return {
    watch: (onChange, onError) =>
      // Not onAuthStateChanged, which doesn't hear of an address being confirmed.
      onIdTokenChanged(
        auth,
        (user) => {
          if (!user) return onChange(null)
          try {
            onChange(accountUser(user))
          } catch (error) {
            onError(error)
          }
        },
        onError,
      ),
    signUp: async (email, password) => {
      const at = signUpAuth()
      try {
        const { user } = await createUserWithEmailAndPassword(at, email, password)
        await sendEmailVerification(user)
      } catch (error) {
        if (accountErrorCode(error) !== 'auth/email-already-in-use') throw error
        await sendPasswordResetEmail(at, email)
      } finally {
        await signOut(at)
      }
    },
    signIn: async (email, password) => {
      await signInWithEmailAndPassword(auth, email, password)
    },
    signOut: () => signOut(auth),
    sendVerification: () => sendEmailVerification(signedIn(auth)),
    checkVerified: async () => {
      const user = signedIn(auth)
      await user.reload()
      // A new token says so to the database's rules, and to `watch`.
      if (user.emailVerified) await user.getIdToken(true)
      return user.emailVerified
    },
    sendPasswordReset: (email) => sendPasswordResetEmail(auth, email),
    deleteAccount: async (password) => {
      const user = signedIn(auth)
      // Firebase deletes an account only just after a sign-in, so its password is asked again.
      await reauthenticateWithCredential(
        user,
        EmailAuthProvider.credential(accountUser(user).email, password),
      )
      await user.reload()
      // The database is closed to an address not confirmed, so nothing is kept for one.
      if (user.emailVerified) {
        await confirmToken(user)
        const { deleteAllData } = await import('./firestore')
        await deleteAllData(app, user.uid)
      }
      await deleteUser(user)
    },
    data: async (user) => {
      await confirmToken(signedIn(auth))
      return (await import('./firestore')).firestoreData(app, user.id)
    },
  }
}

/** Has Firebase tell this app from a script using the project's public config (App Check). */
function protect(app: FirebaseApp, siteKey: string | null) {
  if (siteKey === null) return
  initializeAppCheck(app, {
    provider: new ReCaptchaV3Provider(siteKey),
    isTokenAutoRefreshEnabled: true,
  })
}

/** Renews a token from before the address was confirmed, which the database's rules turn away. */
async function confirmToken(user: User) {
  const { claims } = await user.getIdTokenResult()
  if (claims.email_verified !== true) await user.getIdToken(true)
}

function signedIn(auth: Auth): User {
  if (!auth.currentUser) throw new Error('No one is signed in on this device.')
  return auth.currentUser
}

/** Accounts here are made with an email address, so one without is an error, not a blank. */
function accountUser(user: User): AccountUser {
  if (!user.email) throw new Error(`Account ${user.uid} has no email address.`)
  return { id: user.uid, email: user.email, verified: user.emailVerified }
}
