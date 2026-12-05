/**
 * Plate polygons on the sphere: which plate a present-day point rides on.
 * Rings are lists of [lat, lon] in degrees; they may cross the antimeridian
 * or go round a pole (Antarctica). Edges are short enough in the plate
 * models to treat as straight in latitude and longitude.
 */
// Shared with the build scripts, which run in Node: no imports from the app.

export type Ring = [number, number][]

export interface PlatePolygon {
  plate: number
  /** When the crust appeared and disappeared, Ma (Infinity: always there before; -Infinity: still there). */
  begin: number
  end: number
  rings: Ring[]
}

/** Longitude difference b − a wrapped into (−180, 180]. */
function lonStep(a: number, b: number): number {
  const d = ((((b - a + 180) % 360) + 360) % 360) - 180
  return d === -180 ? 180 : d
}

/**
 * Whether a ring contains a point, by counting its crossings of the meridian
 * north of the point. A ring that winds all the way round in longitude
 * encloses a pole: the one on the side of its mean latitude.
 */
export function ringContains(ring: Ring, lat: number, lon: number): boolean {
  let crossings = 0
  let winding = 0
  let latSum = 0
  const n = ring.length
  for (let i = 0; i < n; i++) {
    const [lat1, lon1] = ring[i]
    const [lat2, lon2] = ring[(i + 1) % n]
    latSum += lat1
    const d = lonStep(lon1, lon2)
    winding += d
    if (d === 0) continue
    const a = lonStep(lon, lon1)
    const b = a + d
    if (a < 0 !== b < 0 && Math.abs(b) < 180) {
      const crossLat = lat1 + ((lat2 - lat1) * -a) / d
      if (crossLat > lat) crossings++
    }
  }
  const aroundPole = Math.abs(winding) > 180
  const holdsNorthPole = aroundPole && latSum / n > 0
  return (crossings % 2 === 1) !== holdsNorthPole
}

export function polygonContains(p: PlatePolygon, lat: number, lon: number): boolean {
  // Rings after the first are holes or further parts; GPlates' static polygons have only outer rings.
  return p.rings.some((r) => ringContains(r, lat, lon))
}

/** Whether a polygon's crust existed at `ma`. */
export const existsAt = (p: PlatePolygon, ma: number) => ma <= p.begin && ma >= p.end
