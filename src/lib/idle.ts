/** Wait this long after start-up, so the map's own first tiles and style go first. */
const START_DELAY_MS = 1500

/**
 * Runs `run` once the browser is idle after start-up, for work that can wait
 * (preloading, restoring a session). Returns a function that cancels it if
 * it hasn't started.
 */
export function afterStartup(run: () => void): () => void {
  let idle: number | undefined
  const timer = setTimeout(() => {
    if ('requestIdleCallback' in window) idle = window.requestIdleCallback(run, { timeout: 3000 })
    else run()
  }, START_DELAY_MS)
  return () => {
    clearTimeout(timer)
    if (idle !== undefined) window.cancelIdleCallback(idle)
  }
}
