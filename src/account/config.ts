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

/**
 * The reCAPTCHA v3 site key (public too) with which Firebase App Check tells
 * this app from a script that calls the project directly. null leaves App
 * Check out: set it before accounts are released (README, "Accounts"), as the
 * free quotas are shared by everyone.
 */
export const APP_CHECK_SITE_KEY: string | null = null
