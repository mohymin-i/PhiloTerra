import type { FirebaseOptions } from 'firebase/app'

/**
 * The Firebase project that keeps accounts (its web app's config, from the
 * Firebase console: Project settings › Your apps). It is public by design:
 * it only names the project, and ships in the page. What a signed-in person
 * may read and write is set by the project's security rules, not by hiding it.
 *
 * null until a project is set up (see README, "Accounts"): the Account tab
 * then says accounts aren't available in this copy of the app.
 */
export const FIREBASE_CONFIG: FirebaseOptions | null = null
