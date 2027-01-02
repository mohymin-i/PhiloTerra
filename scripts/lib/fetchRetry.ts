import { cleanText } from './snapshot.ts'

/**
 * fetch for the dataset builds: free services drop the odd request, so retry
 * with a growing pause, and fail loudly once the tries run out. HTTPS only,
 * redirects included, or anyone on the way could change the data.
 */
export async function fetchWithRetry(
  url: string,
  init: RequestInit = {},
  { tries = 5, delayMs = 5000 } = {},
): Promise<Response> {
  if (!url.startsWith('https://')) throw new Error(`Not an HTTPS address: ${url.slice(0, 100)}`)
  let error = new Error('no attempt made')
  for (let attempt = 1; attempt <= tries; attempt++) {
    try {
      const res = await fetch(url, init)
      if (res.ok && res.url.startsWith('https://')) return res
      error = res.ok
        ? new Error(`redirected off HTTPS, to ${res.url.slice(0, 100)}`)
        : new Error(`HTTP ${res.status}: ${cleanText((await res.text()).slice(0, 200))}`)
    } catch (err) {
      error = err as Error
    }
    if (attempt === tries) break
    console.warn(`${url.slice(0, 100)}: ${error.message}; retrying (${attempt}/${tries})…`)
    await new Promise((r) => setTimeout(r, delayMs * attempt))
  }
  throw new Error(`${url.slice(0, 100)} failed after ${tries} tries: ${error.message}`)
}
