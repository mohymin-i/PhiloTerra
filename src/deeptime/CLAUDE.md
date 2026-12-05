# Deep time

This file adds to the root CLAUDE.md for work in this folder.

- `src/deeptime/`: deep time, pure modules shared with the build script (so they import with `.ts` extensions or not at all). `rotations.ts` (the GPlates `.rot` model: Euler poles as quaternions, slerped between listed times and chained to the spin axis, checked against the GPlates Web Service), `polygons.ts` + `plateRaster.ts` (plate polygons with valid times, rasterized as run-length columns), `paleoMap.ts` (the 1° key maps, `mapAt`: the two maps around a time each carried along its points' plates and blended by nearness in time, with a plain blend where neither reaches), `atlas.ts` (`createAtlas` over a file source: `surfaceAt`, `paleoPosition`). `src/data/deepTime.ts` wires it to `public/data/deeptime/` (the geologic periods, with the ICS chart's colours, are in `src/time/periods.ts`, shared with the slider); the layer (`src/layers/deeptime/`) draws Terrarium tiles from the surface through `addProtocol('ptdeep')`, tinted in Scotese's colours with hillshade, double-buffered per time like an invented world's.

## Gotchas

- The PALEOMAP static polygons have valid times: about 200 exist only today (mostly ocean floor), and much of the sea floor is in none, so a point's plate is found by turning it back to the present on each candidate plate and reading the present-day plate raster, and points left over take their nearest neighbour's plate. A place whose ground is younger than the time shown (Iceland before 15 Ma) or that no polygon holds (Hawaii) gets `younger`/`untraced`, never a made-up position. The PaleoDEMs give heights against the sea level of their own time, and don't draw ice sheets.
