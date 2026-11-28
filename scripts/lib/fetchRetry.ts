/**
 * fetch for the dataset builds: free services drop the odd request, so retry
 * with a growing pause, and fail loudly once the tries run out.
 */
export async function fetchWithRetry(
  url: string,
  init: RequestInit = {},
  { tries = 5, delayMs = 5000 } = {},
): Promise<Response> {
  let error = new Error('no attempt made')
  for (let attempt = 1; attempt <= tries; attempt++) {
    try {
      const res = await fetch(url, init)
      if (res.ok) return res
      error = new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`)
    } catch (err) {
      error = err as Error
    }
    if (attempt === tries) break
    console.warn(`${url.slice(0, 100)}: ${error.message}; retrying (${attempt}/${tries})…`)
    await new Promise((r) => setTimeout(r, delayMs * attempt))
  }
  throw new Error(`${url.slice(0, 100)} failed after ${tries} tries: ${error.message}`)
}
