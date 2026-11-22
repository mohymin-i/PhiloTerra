/**
 * MapLibre v6 loads its web worker from a file next to its main module. Once
 * bundled, that file is no longer next to it, so let Vite bundle the worker
 * (as an ES module, see `worker.format` in vite.config.ts) and point
 * MapLibre at the result. Import this before creating any map.
 */
import { setWorkerUrl } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'

setWorkerUrl(workerUrl)
