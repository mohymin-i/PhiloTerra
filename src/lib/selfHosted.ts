/** Helpers for the app's own datasets in public/data. */

/** URL of a file in public/data, resolved against the page so it works under any base path. */
export function dataUrl(path: string): string {
  return new URL(`${import.meta.env.BASE_URL}data/${path}`, window.location.href).href
}

/**
 * Runs `load` on first use and shares its result. A failed load is
 * forgotten, so the next call (a panel's "Try again") really retries
 * instead of replaying the old error.
 */
export function loadOnce<T>(load: () => Promise<T>): () => Promise<T> {
  let pending: Promise<T> | null = null
  return () => {
    if (!pending) {
      const p = load()
      pending = p
      p.catch(() => {
        if (pending === p) pending = null
      })
    }
    return pending
  }
}
