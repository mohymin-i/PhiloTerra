# Dataset build scripts

This file adds to the root CLAUDE.md for work in this folder.

## Commands

- `node scripts/build-history-data.ts`: rebuild `public/data/history/` (people + events) from Wikidata via QLever (~30 s); prints the records it leaves out for impossible lives
- `node scripts/build-sky-data.ts`: rebuild `public/data/sky/` (HYG stars + d3-celestial constellations)
- `node scripts/build-skyglow.ts`: rebuild `public/data/sky/skyglow.png` (light-pollution estimate from NASA Black Marble via GIBS)
- `node scripts/build-earth-data.ts`: rebuild `public/data/earth/` (Smithsonian volcanoes snapshot with each one's confirmed eruptions, so the map and panel say what was erupting in the year shown, + 0.25° ETOPO elevation/depth grid)
- `node scripts/build-deeptime-data.ts`: rebuild `public/data/deeptime/` (Scotese & Wright 2018 PALEOMAP PaleoDEMs, 1°, from EarthByte, with each point's plate from the PALEOMAP static polygons, + the PALEOMAP rotations and a 0.1° present-day plate raster; ~15 s)
- `node scripts/build-landforms.ts`: rebuild `public/data/earth/landforms.json` (Natural Earth's names of ranges, deserts, plains and other landforms, each long one with a curve to letter its name along, and its peaks, linked to English Wikipedia through Wikidata; corrections to Natural Earth's names, kinds and heights are in `FIXES`, and the build fails if a link is missing, a redirect or a disambiguation page)
- `node scripts/build-culture-data.ts`: rebuild `public/data/culture/countries.json` (capital, official languages and the currencies in use, nationwide apart from those of only part of the country, per ISO code, from Wikidata, with its known errors corrected in `LANGUAGE_FIXES`)
- `node scripts/build-country-shapes.ts`: rebuild `public/data/culture/country-shapes.json` (Natural Earth's 1:50m country outlines as TopoJSON, for `countryAt` where the geocoder finds nothing)
- `node scripts/build-climate-normals.ts`: rebuild `public/data/climate/` (1991–2020 normals) from TerraClimate (~2 min)
- `node scripts/build-borders-data.ts`: rebuild `public/data/borders/` and `src/data/borderPeriods.ts` (Cliopatria, a pinned release, cleaned into a mosaic per period of unchanged borders, as TopoJSON files of consecutive periods; runs mapshaper through `npx` at a pinned version; ~10 minutes)
- The build scripts fetch through `scripts/lib/fetchRetry.ts` (retries, then fails loudly) and must not default missing source fields: store `null` or throw.

## Gotchas

- Historical borders come from Cliopatria (Seshat), not historical-basemaps: that one's snapshots are coarse and wrong in places (Rome still holding western Britain in 500). Cliopatria draws each state separately, so neighbours overlap a little and coasts don't match any coastline data; don't draw the raw file: `scripts/build-borders-data.ts` gives overlaps to the smaller polity, cuts off slivers at their necks, and hands unclaimed strips under 10 km wide along a coast to the polity they touch (otherwise every coast gets a border line). Its years have no year 0 (−1 = 1 BCE): convert them to astronomical. Groups (names in brackets, e.g. "(Anglo-Saxon England)") have no shapes of their own; the build reads them as "part of" and alliances.
- The Wikidata Query Service times out on "people near a big city" and on bulk scans; use QLever (`qlever.dev`) for offline dataset builds. Both return BCE years in astronomical numbering (`-0752` = 753 BCE), matching `src/time/time.ts`.
- Wikidata is moving names that read the same in every language to one `mul` label and removing the English one (Oslo, Marie Curie, Charlemagne). A query that asks only for English labels quietly loses those items: ask the label service for `"en,mul"`, or on QLever take an optional `en` label with `mul` as the fallback (`NAME` in `scripts/build-history-data.ts`). Labels are open to anyone and a snapshot catches their vandalism ("Niki pls" for Niki Lauda), so people are named by their English Wikipedia title first (`nameOf`).
