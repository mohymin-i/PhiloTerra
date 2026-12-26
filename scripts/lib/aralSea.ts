/**
 * The Aral Sea before it dried up. ETOPO holds the ground its water has
 * left since about 1990, so an earlier shore is the edge of what lay below
 * the level measured then. Levels (m above sea level) and areas: P. Micklin,
 * "The Aral Sea Disaster", Annual Review of Earth and Planetary Sciences 35
 * (2007), doi.org/10.1146/annurev.earth.35.031306.140120. It stood within a
 * metre or so of the first from 1911 to 1960.
 */
import type { Feature, MultiPolygon } from 'geojson'

/** Years a shore is shown for, its level (the large and the small sea's) and its measured area (km²). */
export const ARAL_SHORES = [
  { from: 1911, to: 1965, levels: [53.4, 53.4], areaKm2: 67_499 },
  { from: 1965, to: 1973, levels: [51.1, 51.1], areaKm2: 60_200 },
  { from: 1973, to: 1982, levels: [48.3, 48.3], areaKm2: 55_700 },
  { from: 1982, to: 1994, levels: [39.1, 41.1], areaKm2: 39_734 },
] as const

const BOX = { south: 43, north: 47.5, west: 57.5, east: 62.5 }
/** A point in the large sea and one in the small one. */
const SEEDS = [
  [45, 58.4],
  [46.5, 60.7],
]

export interface LakeShore {
  from: number
  to: number
  /** The lake's cells, a rectangle per run along each row. */
  shape: Feature<MultiPolygon>
}

export function lakeShores(heights: Float32Array, width: number, perDegree: number): LakeShore[] {
  const x0 = Math.round((BOX.west + 180) * perDegree)
  const y0 = Math.round((90 - BOX.north) * perDegree)
  const w = Math.round((BOX.east - BOX.west) * perDegree)
  const h = Math.round((BOX.north - BOX.south) * perDegree)
  return ARAL_SHORES.map(({ from, to, levels, areaKm2 }) => {
    const lake = new Uint8Array(w * h)
    SEEDS.forEach(([lat, lon], s) => {
      const stack = [
        Math.floor((BOX.north - lat) * perDegree) * w + Math.floor((lon - BOX.west) * perDegree),
      ]
      while (stack.length > 0) {
        const i = stack.pop()!
        const x = i % w
        const y = (i - x) / w
        if (lake[i] || heights[(y0 + y) * width + x0 + x] > levels[s]) continue
        lake[i] = 1
        if (x === 0 || y === 0 || x === w - 1 || y === h - 1) {
          throw new Error('The Aral Sea runs out of its box')
        }
        stack.push(i - 1, i + 1, i - w, i + w)
      }
    })
    let area = 0
    const coordinates: MultiPolygon['coordinates'] = []
    for (let y = 0; y < h; y++) {
      const north = BOX.north - y / perDegree
      const south = BOX.north - (y + 1) / perDegree
      for (let x = 0; x < w; x++) {
        if (!lake[y * w + x]) continue
        const start = x
        while (x < w && lake[y * w + x]) x++
        const west = BOX.west + start / perDegree
        const east = BOX.west + x / perDegree
        coordinates.push([
          [
            [west, north],
            [west, south],
            [east, south],
            [east, north],
            [west, north],
          ],
        ])
        area +=
          (x - start) * (111.2 / perDegree) ** 2 * Math.cos((((north + south) / 2) * Math.PI) / 180)
      }
    }
    console.log(`Aral Sea ${from}–${to}: ${Math.round(area)} km² (measured ${areaKm2})`)
    if (Math.abs(area / areaKm2 - 1) > 0.1) {
      throw new Error(
        `The Aral Sea's shore of ${from}–${to} is more than 10% off its measured area`,
      )
    }
    return {
      from,
      to,
      shape: { type: 'Feature', properties: {}, geometry: { type: 'MultiPolygon', coordinates } },
    }
  })
}
