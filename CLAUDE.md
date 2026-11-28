# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

PhiloTerra is a globe explorer: pick any place and any moment (from deep geologic time to the future) and see Wikipedia articles, weather/climate, the night sky, historical layers and more. See `about.md` for the product idea and the roadmap in the build order below.

## Commands

- `./launch.sh` / `launch.cmd` / `npm start`: one-step launcher (`scripts/launch.mjs`): checks Node, installs deps when needed, starts the app and opens the browser. `--prod` builds and serves the production build, `--lan` exposes it on the network, `--no-open`.
- `npm run dev`: Vite dev server
- `npm run build`: typecheck + production build to `dist/`
- `npm run typecheck`: `tsc -b`
- `npm run lint`: oxlint
- `npm test`: Vitest (single file: `npx vitest run src/time/time.test.ts`)
- `npm run format`: Prettier (no semicolons, single quotes, width 100)
- `node scripts/build-history-data.ts`: rebuild `public/data/history/` (people + events) from Wikidata via QLever (~30 s)
- `node scripts/build-sky-data.ts`: rebuild `public/data/sky/` (HYG stars + d3-celestial constellations)
- `node scripts/build-skyglow.ts`: rebuild `public/data/sky/skyglow.png` (light-pollution estimate from NASA Black Marble via GIBS)
- `node scripts/build-earth-data.ts`: rebuild `public/data/earth/` (Smithsonian volcanoes snapshot + 0.25° ETOPO elevation/depth grid)
- `node scripts/build-culture-data.ts`: rebuild `public/data/culture/countries.json` (capital, languages, currency per ISO code, from Wikidata)
- `node scripts/build-climate-normals.ts`: rebuild `public/data/climate/` (1991–2020 normals) from TerraClimate (~2 min)
- The build scripts fetch through `scripts/lib/fetchRetry.ts` (retries, then fails loudly) and must not default missing source fields: store `null` or throw.

## Constraints

- **Free APIs only, minimal cost.** Personal, non-commercial project. Prefer no-key APIs, compute in the browser (astronomy etc.) and self-host static datasets. Ask before adding anything paid or key-gated.
- **All platforms.** The web app must work in every modern desktop and mobile browser, and will later be wrapped as native iOS/Android apps (Capacitor or Tauri 2). So: touch-first UI (nothing that only works on hover, 40px touch targets), respect safe-area insets, keep asset paths relative, use only APIs that allow CORS from any origin, and keep platform-specific code behind small adapters.
- **Guided tours are built last**, after every other feature works.
- **Deep time is shelved** until a future update: `DEEP_TIME_RELEASED = false` in `src/features.ts` hides the Deep time button, the "Continents in deep time" layer and its Explore trips, and turns away dates before 10,000 BCE (typed or in links). Keep its code and tests working; don't release it unless asked.
- **Fail visibly; don't paper over missing data.** If a value can't be loaded or isn't known, show an error (with Try again) or leave it out; never substitute a made-up default (a date, a colour, 0 °C, "darkest sky"), and never swallow an error with an empty `catch`. Absence that is a real answer (no articles nearby, at sea) is shown as such.

## Architecture

A static, browser-only React + TypeScript app, with MapLibre GL (v6) in globe projection over free OpenFreeMap tiles.

- `src/time/time.ts`: **every moment is one number**, a decimal astronomical year (0 = 1 BCE). Covers Ma through the future. **All dates are Gregorian**, extended back before 1582 (as JS Date is); dates that sources give in the Julian calendar go through `fromJulianCalendar`. Includes formatting/parsing (`formatClock`: 24-hour unless the user picks 12-hour) and the two slider scales (`historical`, log-scale `geologic`, which stops at `GEO_MAX_MA` = 500 Ma; earlier dates can only be typed and show `accuracyWarning`).
- `src/state/store.ts`: zustand store (`view`, `place`, `year`, `timeMode`, `activeLayers`, `flyRequest`, plus the per-device `clock` preference saved via `src/lib/storage.ts`). `src/state/url.ts` + `syncUrl.ts` mirror the shareable parts into the URL hash (and follow `hashchange`) so views are shareable.
- `src/lib/fetcher.ts`: **all network access goes through `fetchJson`**: memory (LRU, `MEMORY_ENTRIES`) + IndexedDB cache with TTL (expired entries pruned once per session; the app's own `public/data` files skip IndexedDB and rely on the HTTP cache, so a rebuilt dataset shows up at once), in-flight de-duplication, per-host rate limits (`DEFAULT_HOST_INTERVALS`), and Wikimedia's `Api-User-Agent` header.
- `src/lib/geocode.ts`: Photon search/reverse geocoding. `src/lib/wiki.ts`: Wikipedia geosearch, Commons photos, and the "Geology/Flora/Fauna of …" articles for a place's city, region and country (one title query; redirects followed). `src/lib/openMeteo.ts`: forecast, recorded weather since 1940, projections, marine.
- `src/data/`: readers for **self-hosted datasets** in `public/data/` (5°/10° JSON tiles + `index.json`, loaded only near the place). `history.ts` (Wikidata people/events; slider filtering is local), `climate.ts` (TerraClimate normals). Prefer this pattern whenever a live API would be slow or costly per place. Build file URLs with `dataUrl` and load shared files (indexes, grids, catalogs) with `loadOnce` (`src/lib/selfHosted.ts`), which forgets a failed load so Try again retries; `fetchFile` (`fetcher.ts`) is for binary files.
- Shared helpers, so they aren't re-written per feature: `src/lib/math.ts` (`clamp`, `mod`, piecewise `interpolate`, `rgbRamp` colour scales), `src/lib/geo.ts` (`LatLon`, `wrapLongitude`, `formatLatitude`/`formatLongitude`, `coordKey` for request keys), `src/lib/polygons.ts` (one `labelPoint` per area, `partArea`, box clipping, `outlineLines` without the ±180° seams, `boxesAround` for views across the antimeridian). astronomy-engine's `AstroTime` takes a `Date` and has `.date`; convert with `astroTimeForYear`/`yearOfAstroTime` rather than J2000 arithmetic.
- `src/sky/`: astronomy in the browser with astronomy-engine. `astro.ts` (sun/moon/planets/eclipses; times shown in **local solar time**, since time zones are modern and need a lookup), `catalog.ts` (stars + proper motion), `project.ts` (J2000 → horizon via `Rotation_EQJ_HOR`, stereographic dome). The planetarium is `src/layers/sky/SkyView.tsx` (canvas, opened from the Sky panel).
- `src/components/charts/`: dependency-free SVG `LineChart`/`BarChart` (crosshair tooltip, touch, legend + direct labels). Colors come from `--series-n` tokens validated with the dataviz skill; assign slots in order.
- `useQuery(key, fn)` (`src/lib/useQuery.ts`) for async data in components; the key must capture every input. `QueryStatus` (`src/components/ui.tsx`) renders loading/empty/error states, with a Try again button for failures.
- `src/map/usePopupOnClick.ts` for clickable map features (layer ids start with `INTERACTIVE_PREFIX` so clicks don't move the selected place).
- Map layers: `useGeoJsonLayer` (+ `pointFeatures` for a dot per item) or `useRasterLayer` for tiles. A layer that loads data returns `<MapLayerStatus query what />` (`src/components/ui.tsx`), so a failure shows "Couldn't load … Try again" above the map instead of an empty globe; `useLastDefined` keeps the previous data on screen while the next request loads. `AroundList` is the shared "Around <year> / All time" list for people and events.
- **Performance rules:** the place panel uses a _settled_ year (`useSettledValue`, 250 ms) and memoized sections, so panels never recompute mid-drag; map layers follow the live year and must stay cheap (prefer `setPaintProperty` expressions over rebuilding GeoJSON; compute per-list values like `timeWindow` once, not per item). A map layer that fetches per year keys its request on `useSettledValue(year)` (see borders, earthquakes), so a drag doesn't send a request per step. Heavy layers (astronomy, satellites, planetarium) load lazily via `lazyNamed` (`src/layers/lazy.ts`); keep small layers static to avoid request waterfalls.
- `src/layers/`: one folder per feature, registered in `registry.ts`. A `LayerDef` (`types.ts`) can provide a `MapLayer` (adds sources/layers to the map in an effect, removes them on cleanup), a `Panel` (section in the place panel) and `supportsYear`. Keep the definition in `index.ts` and components in their own `.tsx` files (fast-refresh lint rule).
- `src/map/GlobeMap.tsx`: creates the map, handles clicks/fly requests, renders active layers' `MapLayer`s (each in an error boundary). `src/map/baseLayers.ts` records the base style's layers. Hide them with `hideBaseLayers` (counted, so two overlays can't undo each other: deep time hides the whole base map, historical borders hide today's borders and country names). `areaLayerSlot` puts area overlays under the base water (clean coasts) or, while a raster overlay covers it, just above that raster. Historical borders draw one label per polity, moved into view when its usual spot is off screen (`src/layers/borders/mapData.ts`).
- `src/components/`: search box, layer menu, place panel, time slider.
- `site/`: the landing page (static HTML, screenshots in `site/img/`). `.github/workflows/pages.yml` publishes it to GitHub Pages on pushes to `main`, with the app at `/app/`, so app paths must stay relative; `ci.yml` runs Prettier, lint, tests and the build on pull requests. Deep links into the app are URL hashes (`writeUrlState`).

## Gotchas

- Check data licences before self-hosting: the World Atlas of Night Sky Brightness forbids redistribution, so light pollution is estimated from public-domain NASA Black Marble instead.
- Open-Meteo counts long date ranges as many calls (30 years of daily data ≈ 235). Keep multi-year requests out of the per-place path, or self-host the result.
- GPlates (`gws.gplates.org`) answers `[999.99, 999.99]` for a point no plate carried at that time (Iceland, most ocean floor before ~200 Ma); `paleoPosition` maps it to null. Passing it to a MapLibre `Marker` throws and takes the whole deep-time layer down.
- In globe projection `map.getBounds()` is far wider than what's on screen; measure the view by `unproject`ing screen points.
- Photon's reverse geocoding returns the nearest object of any kind (a shop, a radio mast), so clicked points are named after their area (`reverseLabel`); search results keep their own names.
- Vitest runs a function returned from `beforeEach` as cleanup: write `beforeEach(() => { mock.mockReset() })` with braces, or the mock is called after every test.
- The Wikidata Query Service times out on "people near a big city" and on bulk scans; use QLever (`qlever.dev`) for offline dataset builds. Both return BCE years in astronomical numbering (`-0752` = 753 BCE), matching `src/time/time.ts`.
- MapLibre v6's web worker needs two fixes: `vite.config.ts` excludes `maplibre-gl` from dependency pre-bundling (dev), and `src/map/maplibreWorker.ts` bundles the worker via `?worker&url` + `setWorkerUrl` with `worker.format: 'es'` (production). Without them the map stays blank.
- `satellite.js` is pinned to 6.0.2: v7 bundles a WASM/pthreads build that breaks the Vite production build.
- Always check the **exit code** of `npm run build` (don't pipe it through `tail`): a failing build can still print a plausible last line.
- MapLibre's CSS sets `position: relative` on the map container and loads after `index.css`; size the container explicitly and use more specific selectors to override `.maplibregl-*` styles.
