import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // Relative asset paths so the build works from any folder, static host or
  // native app wrapper (Capacitor/Tauri).
  base: './',
  // MapLibre v6 loads its web worker from a sibling file; pre-bundling
  // moves the main module away from it and the worker fails to load.
  optimizeDeps: { exclude: ['maplibre-gl'] },
  build: {
    chunkSizeWarningLimit: 1500,
    rolldownOptions: {
      output: {
        // MapLibre is three quarters of the code and seldom changes: in a file
        // of its own, it stays cached when the app is updated. Only its
        // script: its CSS has to stay after index.css, in the same file.
        codeSplitting: {
          groups: [{ name: 'maplibre', test: /node_modules\/maplibre-gl\/.*\.m?js$/ }],
        },
      },
    },
  },
  // MapLibre's worker is an ES module (see src/map/maplibreWorker.ts).
  worker: { format: 'es' },
  // Some tests build whole worlds: 3–4 s on a laptop, over Vitest's 5 s limit
  // on a busy CI runner.
  test: { testTimeout: 30_000 },
})
