import { getLayer } from './registry'

/** Wait this long after start-up, so the map's own first tiles and style go first. */
const START_DELAY_MS = 1500

/** Navigator.connection (Network Information API) where the browser has it. */
const saveData = () =>
  (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true

/**
 * Preloads the given layers' shared data and code (LayerDef.preload) once the
 * browser is idle after start-up, unless the device asks to save data.
 * Returns a function that cancels it if it hasn't started. A failed preload
 * only loses the head start: the panel loads (and reports any error) as usual.
 */
export function preloadLayers(ids: readonly string[]): () => void {
  if (saveData()) return () => {}
  let idle: number | undefined
  const run = () => {
    for (const id of ids) {
      const layer = getLayer(id)
      layer?.preload?.().catch((e: unknown) => {
        console.warn(`PhiloTerra: couldn't preload ${layer.name}; it will load when needed.`, e)
      })
    }
  }
  const timer = setTimeout(() => {
    if ('requestIdleCallback' in window) idle = window.requestIdleCallback(run, { timeout: 3000 })
    else run()
  }, START_DELAY_MS)
  return () => {
    clearTimeout(timer)
    if (idle !== undefined) window.cancelIdleCallback(idle)
  }
}
