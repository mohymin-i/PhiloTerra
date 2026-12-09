import { afterStartup } from '../lib/idle'
import { getLayer } from './registry'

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
  return afterStartup(() => {
    for (const id of ids) {
      const layer = getLayer(id)
      layer?.preload?.().catch((e: unknown) => {
        console.warn(`PhiloTerra: couldn't preload ${layer.name}; it will load when needed.`, e)
      })
    }
  })
}
