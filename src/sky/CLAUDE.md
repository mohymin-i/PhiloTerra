# Sky

This file adds to the root CLAUDE.md for work in this folder.

- `src/sky/`: astronomy in the browser with astronomy-engine. `astro.ts` (sun/moon/planets/eclipses; times shown in **local solar time**, since time zones are modern and need a lookup), `catalog.ts` (stars + proper motion), `project.ts` (J2000 → horizon via `Rotation_EQJ_HOR`, stereographic dome). The planetarium is `src/layers/sky/SkyView.tsx` (canvas, opened from the Sky panel).
