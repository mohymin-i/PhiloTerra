# Charts

This file adds to the root CLAUDE.md for work in this folder.

- `src/components/charts/`: dependency-free SVG `LineChart`/`BarChart` (crosshair tooltip, touch, legend + direct labels). Colors come from `--series-n` tokens validated with the dataviz skill (for both themes' panels); assign slots in order. Convert values to the user's unit before charting (`convertTemperature` …) and label ticks with `formatInUnit`.
