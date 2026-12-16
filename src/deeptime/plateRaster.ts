/**
 * Which plate polygons each present-day spot lies in, on a fine grid of
 * cells (centres at lon −180 + (col + ½)·step, lat 90 − (row + ½)·step).
 * A cell may lie in more than one polygon when they cover different times
 * (Cape Town's crust has one polygon before 600 Ma and another after), so
 * each cell holds the index of a list of polygons.
 *
 * Built by scanning each meridian, as `ringContains` counts crossings, and
 * stored column by column as runs, which keeps a 0.1° grid small.
 */
import type { PlatePolygon } from './polygons.ts'

export interface PlateRaster {
  width: number
  height: number
  /** Per cell, column-major: index into `lists`. */
  cells: Uint16Array
  /** Each list of polygon indexes (list 0 is empty: no plate). */
  lists: number[][]
}

function lonStep(a: number, b: number): number {
  const d = ((((b - a + 180) % 360) + 360) % 360) - 180
  return d === -180 ? 180 : d
}

export function rasterizePolygons(
  polygons: readonly PlatePolygon[],
  width: number,
  height: number,
): PlateRaster {
  const lists: number[][] = [[]]
  const listIds = new Map<string, number>([['', 0]])
  const cells = new Uint16Array(width * height)
  // Per ring: its edges and whether it encloses the North Pole (see ringContains).
  const rings = polygons.flatMap((p, index) =>
    p.rings.map((ring) => {
      let winding = 0
      let latSum = 0
      for (let i = 0; i < ring.length; i++) {
        winding += lonStep(ring[i][1], ring[(i + 1) % ring.length][1])
        latSum += ring[i][0]
      }
      return { index, ring, north: Math.abs(winding) > 180 && latSum / ring.length > 0 }
    }),
  )
  const stepLat = 180 / height
  const column: number[][] = Array.from({ length: height }, () => [])
  for (let col = 0; col < width; col++) {
    const lon = -180 + ((col + 0.5) * 360) / width
    for (const c of column) c.length = 0
    for (const { index, ring, north } of rings) {
      const crossings: number[] = []
      for (let i = 0; i < ring.length; i++) {
        const [lat1, lon1] = ring[i]
        const [lat2, lon2] = ring[(i + 1) % ring.length]
        const d = lonStep(lon1, lon2)
        if (d === 0) continue
        const a = lonStep(lon, lon1)
        const b = a + d
        if (a < 0 !== b < 0 && Math.abs(b) < 180) crossings.push(lat1 + ((lat2 - lat1) * -a) / d)
      }
      if (!crossings.length && !north) continue
      crossings.sort((x, y) => y - x)
      // Walk south from the pole, flipping inside/outside at each crossing.
      let inside = north
      let k = 0
      for (let row = 0; row < height; row++) {
        const lat = 90 - (row + 0.5) * stepLat
        while (k < crossings.length && crossings[k] > lat) {
          inside = !inside
          k++
        }
        if (inside) {
          const list = column[row]
          if (!list.includes(index)) list.push(index)
        }
      }
    }
    for (let row = 0; row < height; row++) {
      const list = column[row].sort((x, y) => x - y)
      const key = list.join(',')
      let id = listIds.get(key)
      if (id === undefined) {
        id = lists.length
        lists.push([...list])
        listIds.set(key, id)
      }
      cells[col * height + row] = id
    }
  }
  if (lists.length > 0xffff) throw new Error('Too many polygon lists for the plate raster')
  return { width, height, cells, lists }
}

/** The cell a point falls in (column-major index). */
export function rasterCell(r: PlateRaster, lat: number, lon: number): number {
  const col = Math.min(
    r.width - 1,
    Math.floor(((((lon + 180) % 360) + 360) % 360) * (r.width / 360)),
  )
  const row = Math.min(r.height - 1, Math.max(0, Math.floor((90 - lat) * (r.height / 180))))
  return col * r.height + row
}

/**
 * Runs, column by column: a header of width, height and each column's first
 * run (Uint32), then each run's list id and length (Uint16 pairs).
 */
export function encodePlateRaster(r: PlateRaster): Uint8Array {
  const starts: number[] = []
  const runs: number[] = []
  for (let col = 0; col < r.width; col++) {
    starts.push(runs.length / 2)
    let row = 0
    while (row < r.height) {
      const id = r.cells[col * r.height + row]
      let n = 1
      while (row + n < r.height && n < 0xffff && r.cells[col * r.height + row + n] === id) n++
      runs.push(id, n)
      row += n
    }
  }
  starts.push(runs.length / 2)
  const header = 2 + starts.length
  const out = new Uint8Array(4 * header + 2 * runs.length)
  const view = new DataView(out.buffer)
  view.setUint32(0, r.width, true)
  view.setUint32(4, r.height, true)
  starts.forEach((s, i) => view.setUint32(8 + 4 * i, s, true))
  runs.forEach((v, i) => view.setUint16(4 * header + 2 * i, v, true))
  return out
}

export function decodePlateRaster(bytes: ArrayBuffer, lists: number[][]): PlateRaster {
  const view = new DataView(bytes)
  const width = view.getUint32(0, true)
  const height = view.getUint32(4, true)
  const header = 2 + width + 1
  const cells = new Uint16Array(width * height)
  for (let col = 0; col < width; col++) {
    const from = view.getUint32(8 + 4 * col, true)
    const to = view.getUint32(8 + 4 * (col + 1), true)
    let row = 0
    for (let k = from; k < to; k++) {
      const id = view.getUint16(4 * header + 4 * k, true)
      const n = view.getUint16(4 * header + 4 * k + 2, true)
      cells.fill(id, col * height + row, col * height + row + n)
      row += n
    }
    if (row !== height) throw new Error('The plate raster is damaged')
  }
  for (const id of cells) if (id >= lists.length) throw new Error('The plate raster is damaged')
  return { width, height, cells, lists }
}
