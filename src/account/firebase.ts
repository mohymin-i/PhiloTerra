/**
 * The account service on Firebase Authentication, with email and password,
 * and Cloud Firestore for what each person keeps (`firestore.ts`, loaded once
 * someone is signed in). The only modules that load Firebase; `store.ts`
 * imports this one lazily, so the SDK downloads only when someone opens
 * their account or was signed in.
 */
import { initializeApp, type FirebaseOptions } from 'firebase/app'
import {
  browserLocalPersistence,
  createUserWithEmailAndPassword,
  deleteUser,
  EmailAuthProvider,
  indexedDBLocalPersistence,
  initializeAuth,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth'
import type { AccountService, AccountUser } from './service'

export function connectFirebase(config: FirebaseOptions): AccountService {
  // initializeAuth rather than getAuth: without the popup and redirect code
  // the bundle is smaller and sign-in also works inside a native app's web
  // view, which has no popups. The session is kept in IndexedDB, or in
  // localStorage where IndexedDB is unavailable.
  const app = initializeApp(config)
  const auth = initializeAuth(app, {
    persistence: [indexedDBLocalPersistence, browserLocalPersistence],
  })
  return {
    watch: (onChange, onError) =>
      onAuthStateChanged(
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
      await createUserWithEmailAndPassword(auth, email, password)
    },
    signIn: async (email, password) => {
      await signInWithEmailAndPassword(auth, email, password)
    },
    signOut: () => signOut(auth),
    sendPasswordReset: (email) => sendPasswordResetEmail(auth, email),
    deleteAccount: async (password) => {
      const user = signedIn(auth)
      // Firebase deletes an account only just after a sign-in, so its password is asked again.
      await reauthenticateWithCredential(
        user,
        EmailAuthProvider.credential(accountUser(user).email, password),
      )
      const { deleteAllData } = await import('./firestore')
      await deleteAllData(app, user.uid)
      await deleteUser(user)
    },
    data: async (user) => (await import('./firestore')).firestoreData(app, user.id),
  }
}

function signedIn(auth: Auth): User {
  if (!auth.currentUser) throw new Error('No one is signed in on this device.')
  return auth.currentUser
}

/** Accounts here are made with an email address, so one without is an error, not a blank. */
function accountUser(user: User): AccountUser {
  if (!user.email) throw new Error(`Account ${user.uid} has no email address.`)
  return { id: user.uid, email: user.email }
}
