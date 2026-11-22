/**
 * Small persistent key-value storage for per-device conveniences (saved
 * views). Uses localStorage today; a native app wrapper can swap this one
 * module for its own preferences API. Every access is guarded: storage can
 * be unavailable (private mode, blocked site data) and the app must still work.
 */
export function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw === null ? fallback : (JSON.parse(raw) as T)
  } catch {
    return fallback
  }
}

/** Returns false when the value couldn't be stored. */
export function writeJson(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}
