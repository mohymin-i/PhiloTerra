# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

PhiloTerra is a globe explorer: pick any place and any moment (from deep geologic time to the future) and see Wikipedia articles, weather/climate, the night sky, historical layers and more. See `about.md` for the product idea and the roadmap in the build order below.

## Commands

- `npm run dev`: Vite dev server
- `npm run build`: typecheck + production build to `dist/`
- `npm run typecheck`: `tsc -b`
- `npm run lint`: oxlint
- `npm test`: Vitest (single file: `npx vitest run src/time/time.test.ts`)
- `npm run format`: Prettier (no semicolons, single quotes, width 100)

## Constraints

- **Free APIs only, minimal cost.** Personal, non-commercial project. Prefer no-key APIs, compute in the browser (astronomy etc.) and self-host static datasets. Ask before adding anything paid or key-gated.
- **All platforms.** The web app must work in every modern desktop and mobile browser, and will later be wrapped as native iOS/Android apps (Capacitor or Tauri 2). So: touch-first UI (nothing that only works on hover, 40px touch targets), respect safe-area insets, keep asset paths relative, use only APIs that allow CORS from any origin, and keep platform-specific code behind small adapters.
- **Guided tours are built last**, after every other feature works.

## Architecture

A static, browser-only React + TypeScript app, with MapLibre GL (v6) in globe projection over free OpenFreeMap tiles.

- `src/time/time.ts`: **every moment is one number**, a decimal astronomical year (0 = 1 BCE). Covers Ma through the future. Includes formatting/parsing and the two slider scales (`historical`, log-scale `geologic`).
- `src/state/store.ts`: zustand store (`view`, `place`, `year`, `timeMode`, `activeLayers`, `flyRequest`). `src/state/url.ts` + `syncUrl.ts` mirror it into the URL hash so views are shareable.
- `src/lib/fetcher.ts`: **all network access goes through `fetchJson`**: memory + IndexedDB cache with TTL, in-flight de-duplication, per-host rate limits (`DEFAULT_HOST_INTERVALS`), and Wikimedia's `Api-User-Agent` header.
- `src/lib/geocode.ts`: Photon search/reverse geocoding.
- `src/layers/`: one folder per feature, registered in `registry.ts`. A `LayerDef` (`types.ts`) can provide a `MapLayer` (adds sources/layers to the map in an effect, removes them on cleanup), a `Panel` (section in the place panel) and `supportsYear`. Keep the definition in `index.ts` and components in their own `.tsx` files (fast-refresh lint rule).
- `src/map/GlobeMap.tsx`: creates the map, handles clicks/fly requests, renders active layers' `MapLayer`s.
- `src/components/`: search box, layer menu, place panel, time slider.

## Gotchas

- `vite.config.ts` excludes `maplibre-gl` from dependency pre-bundling; otherwise its web worker fails to load in dev and the map stays blank.
- MapLibre's CSS sets `position: relative` on the map container and loads after `index.css`; size the container explicitly and use more specific selectors to override `.maplibregl-*` styles.
