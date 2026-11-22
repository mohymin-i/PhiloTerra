import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // Relative asset paths so the build works from any folder, static host or
  // native app wrapper (Capacitor/Tauri).
  base: './',
  // MapLibre v6 loads its web worker from a sibling file; pre-bundling
  // moves the main module away from it and the worker fails to load.
  optimizeDeps: { exclude: ['maplibre-gl'] },
  build: { chunkSizeWarningLimit: 1500 },
  // MapLibre's worker is an ES module (see src/map/maplibreWorker.ts).
  worker: { format: 'es' },
})
