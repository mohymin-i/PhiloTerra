/**
 * For tests, which run under Node: the app's self-hosted datasets in
 * public/data, read from disk, and Earth's heights on a world's grid.
 */
import type { Grid } from './grid'

interface NodeFs {
  readFileSync(path: URL): Uint8Array
  readdirSync(path: URL): string[]
}
// The app's types leave Node's out.
export const fs = (
  globalThis as unknown as { process: { getBuiltinModule(id: 'node:fs'): NodeFs } }
).process.getBuiltinModule('node:fs')

/** A file or folder in public/data. */
export const data = (path: string) => new URL(`../../public/data/${path}`, import.meta.url)

/**
 * Earth's heights on the grid, m: ETOPO every 0.25° (Int16, row 0 at
 * 90° N, column 0 at 180° W), averaged over about a cell's width.
 */
export function earthHeights(grid: Grid): Int16Array {
  const etopo = new Int16Array(new Uint8Array(fs.readFileSync(data('earth/elevation.bin'))).buffer)
  const elevation = new Int16Array(grid.count)
  for (let c = 0; c < grid.count; c++) {
    const lat = (Math.asin(grid.xyz[3 * c + 2]) * 180) / Math.PI
    const lon = (Math.atan2(grid.xyz[3 * c + 1], grid.xyz[3 * c]) * 180) / Math.PI
    const row = Math.round((90 - lat) * 4)
    const col = Math.round((lon + 180) * 4)
    let sum = 0
    for (let dr = -2; dr <= 2; dr++) {
      for (let dc = -2; dc <= 2; dc++) {
        const r = Math.min(720, Math.max(0, row + dr))
        sum += etopo[r * 1441 + ((((col + dc) % 1440) + 1440) % 1440)]
      }
    }
    elevation[c] = Math.round(sum / 25)
  }
  return elevation
}
