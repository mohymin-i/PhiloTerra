import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'
import { STYLE_URL } from './src/map/styleUrl.ts'

/**
 * Has the page fetch what the map needs alongside the code, rather than once
 * the code has run and asked for it: the map's style, a connection to its
 * tiles, and MapLibre's worker (whose file name changes with each version).
 * Also moves the stylesheet below the start screen, which has its own styles:
 * in the head, it would keep the page blank until it had arrived. The code
 * still waits for it, as scripts do for the stylesheets before them.
 */
function fasterStart(): Plugin {
  return {
    name: 'faster-start',
    transformIndexHtml: {
      order: 'post',
      handler(html, { bundle }) {
        const link = (attrs: Record<string, string>) => ({
          tag: 'link',
          attrs: { ...attrs, crossorigin: '' },
          injectTo: 'head' as const,
        })
        const tags = [
          link({ rel: 'preconnect', href: new URL(STYLE_URL).origin }),
          link({ rel: 'preload', as: 'fetch', href: STYLE_URL }),
        ]
        // The dev server has no bundle, and serves the worker and styles from this computer.
        if (!bundle) return tags
        const worker = Object.keys(bundle).find((f) => /\/maplibre-gl-worker-[^/]+\.js$/.test(f))
        const stylesheet = html.match(/ *<link rel="stylesheet"[^>]*>\n/)?.[0]
        if (!worker)
          throw new Error("MapLibre's worker isn't in the build, so it can't be preloaded")
        if (!stylesheet) throw new Error("The build's page has no stylesheet to move")
        // Without as="worker", which Chrome doesn't take; the worker then finds it in the cache.
        tags.push(link({ rel: 'modulepreload', href: `./${worker}` }))
        return {
          html: html.replace(stylesheet, '').replace('  </body>', `${stylesheet}  </body>`),
          tags,
        }
      },
    },
  }
}

/**
 * The development server opens files in the developer's editor for whoever
 * asks (`/__open-in-editor`, for its error overlay), without looking at who
 * does: any website could, or with --host anyone on the network. This lets
 * through only the app's own page, on this computer. It runs before Vite's
 * handler, as plugins' middlewares do.
 */
export function guardOpenInEditor(): Plugin {
  return {
    name: 'guard-open-in-editor',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__open-in-editor', (req, res, next) => {
        const local = /^(::1|(::ffff:)?127\.\d+\.\d+\.\d+)$/.test(req.socket.remoteAddress ?? '')
        if (local && req.headers['sec-fetch-site'] === 'same-origin') return next()
        res.statusCode = 403
        res.end('Only the app itself may open files in the editor.')
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), fasterStart(), guardOpenInEditor()],
  // Relative asset paths so the build works from any folder, static host or
  // native app wrapper (Capacitor/Tauri).
  base: './',
  // MapLibre v6 loads its web worker from a sibling file; pre-bundling
  // moves the main module away from it and the worker fails to load.
  optimizeDeps: { exclude: ['maplibre-gl'] },
  // Only what the app is made of, not everything in the project's folder
  // (local settings, reports, .git).
  server: { fs: { allow: ['index.html', 'src', 'public', 'node_modules'] } },
  build: {
    chunkSizeWarningLimit: 1500,
    rolldownOptions: {
      output: {
        // MapLibre is two thirds of the code and seldom changes: in a file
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
