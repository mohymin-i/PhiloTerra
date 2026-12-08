/**
 * Plate rotations: where a plate was at any time, from a plate model's
 * finite rotations (as GPlates reads them). A model lists, for each plate,
 * Euler poles (latitude, longitude, angle) at a series of times relative to
 * another plate; the plate's position relative to the spin axis is that
 * rotation composed with its fixed plate's, down to plate 0. Between listed
 * times the rotation is interpolated along the shortest arc between the two
 * quaternions (spherical linear interpolation), as GPlates does.
 *
 * Pure and shared by the build (`scripts/build-deeptime-data.ts`) and the app.
 */

/** A quaternion (w, x, y, z) of unit length. */
export type Quat = readonly [number, number, number, number]

/** A rotation sequence: one moving plate relative to one fixed plate over a span of time. */
export interface Sequence {
  moving: number
  fixed: number
  /** [time Ma, pole latitude °, pole longitude °, angle °], oldest last. */
  poles: [number, number, number, number][]
}

export interface RotationModel {
  /** Every sequence of a moving plate, in file order. */
  byPlate: Map<number, Sequence[]>
}

const RAD = Math.PI / 180
export const IDENTITY: Quat = [1, 0, 0, 0]

/** Unit vector for a latitude and longitude in degrees. */
export function toVector(lat: number, lon: number): [number, number, number] {
  const phi = lat * RAD
  const lambda = lon * RAD
  return [Math.cos(phi) * Math.cos(lambda), Math.cos(phi) * Math.sin(lambda), Math.sin(phi)]
}

/** Latitude and longitude in degrees of a (not necessarily unit) vector. */
export function toLatLon(x: number, y: number, z: number): { lat: number; lon: number } {
  return {
    lat: Math.atan2(z, Math.hypot(x, y)) / RAD,
    lon: Math.atan2(y, x) / RAD,
  }
}

/** The rotation by `angle` degrees about the pole at (lat, lon), anticlockwise looking down on it. */
export function poleQuat(lat: number, lon: number, angle: number): Quat {
  const [x, y, z] = toVector(lat, lon)
  const half = (angle * RAD) / 2
  const s = Math.sin(half)
  return [Math.cos(half), s * x, s * y, s * z]
}

/** a ∘ b: first b, then a. */
export function multiply(a: Quat, b: Quat): Quat {
  const [aw, ax, ay, az] = a
  const [bw, bx, by, bz] = b
  return [
    aw * bw - ax * bx - ay * by - az * bz,
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
  ]
}

export function inverse(q: Quat): Quat {
  return [q[0], -q[1], -q[2], -q[3]]
}

/** Spherical linear interpolation from a (t = 0) to b (t = 1), the short way round. */
export function slerp(a: Quat, b: Quat, t: number): Quat {
  let dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]
  let bb: Quat = b
  if (dot < 0) {
    dot = -dot
    bb = [-b[0], -b[1], -b[2], -b[3]]
  }
  if (dot > 0.9999995) {
    // Nearly the same rotation: a straight blend is exact enough and avoids 0/0.
    const q: Quat = [
      a[0] + t * (bb[0] - a[0]),
      a[1] + t * (bb[1] - a[1]),
      a[2] + t * (bb[2] - a[2]),
      a[3] + t * (bb[3] - a[3]),
    ]
    const n = Math.hypot(...q)
    return [q[0] / n, q[1] / n, q[2] / n, q[3] / n]
  }
  const theta = Math.acos(dot)
  const s = Math.sin(theta)
  const wa = Math.sin((1 - t) * theta) / s
  const wb = Math.sin(t * theta) / s
  return [
    wa * a[0] + wb * bb[0],
    wa * a[1] + wb * bb[1],
    wa * a[2] + wb * bb[2],
    wa * a[3] + wb * bb[3],
  ]
}

/** A rotation as a row-major 3×3 matrix, to turn many points quickly. */
export function toMatrix(q: Quat): Float64Array {
  const [w, x, y, z] = q
  return Float64Array.of(
    1 - 2 * (y * y + z * z),
    2 * (x * y - w * z),
    2 * (x * z + w * y),
    2 * (x * y + w * z),
    1 - 2 * (x * x + z * z),
    2 * (y * z - w * x),
    2 * (x * z - w * y),
    2 * (y * z + w * x),
    1 - 2 * (x * x + y * y),
  )
}

export function rotatePoint(q: Quat, lat: number, lon: number): { lat: number; lon: number } {
  const [x, y, z] = toVector(lat, lon)
  const m = toMatrix(q)
  return toLatLon(
    m[0] * x + m[1] * y + m[2] * z,
    m[3] * x + m[4] * y + m[5] * z,
    m[6] * x + m[7] * y + m[8] * z,
  )
}

/**
 * Reads a GPlates .rot file: lines of `moving time lat lon angle fixed !comment`.
 * Plate 999 marks comment lines. Consecutive lines with the same moving and
 * fixed plate form one sequence.
 */
export function parseRotationFile(text: string): Sequence[] {
  const sequences: Sequence[] = []
  for (const raw of text.split(/\r?\n|\r/)) {
    const line = raw.split('!')[0].trim()
    if (!line) continue
    const f = line.split(/\s+/).map(Number)
    if (f.length < 6 || f.some((v) => !Number.isFinite(v))) {
      throw new Error(`Unreadable rotation line: ${raw}`)
    }
    const [moving, time, lat, lon, angle, fixed] = f
    if (moving === 999) continue
    const last = sequences.at(-1)
    if (last && last.moving === moving && last.fixed === fixed) {
      last.poles.push([time, lat, lon, angle])
    } else {
      sequences.push({ moving, fixed, poles: [[time, lat, lon, angle]] })
    }
  }
  return sequences
}

export function rotationModel(sequences: Sequence[]): RotationModel {
  const byPlate = new Map<number, Sequence[]>()
  for (const s of sequences) {
    // Future poles (negative times) aren't used; drop them so each sequence runs forward in time.
    const poles = s.poles.filter((p) => p[0] >= 0).sort((a, b) => a[0] - b[0])
    if (!poles.length) continue
    const list = byPlate.get(s.moving) ?? []
    list.push({ ...s, poles })
    byPlate.set(s.moving, list)
  }
  return { byPlate }
}

/**
 * The rotation of `plate` relative to its fixed plate at `ma`, and which
 * plate that is; null if no sequence of the plate covers the time.
 */
function relativeRotation(
  model: RotationModel,
  plate: number,
  ma: number,
): { q: Quat; fixed: number } | null {
  const list = model.byPlate.get(plate)
  if (!list) return null
  for (const s of list) {
    const p = s.poles
    if (ma < p[0][0] || ma > p[p.length - 1][0]) continue
    let i = 1
    while (i < p.length - 1 && p[i][0] < ma) i++
    const [t0, lat0, lon0, a0] = p[i - 1]
    const [t1, lat1, lon1, a1] = p[i] ?? p[i - 1]
    const q0 = poleQuat(lat0, lon0, a0)
    if (t1 === t0) return { q: q0, fixed: s.fixed }
    return { q: slerp(q0, poleQuat(lat1, lon1, a1), (ma - t0) / (t1 - t0)), fixed: s.fixed }
  }
  return null
}

/**
 * The total rotation of a plate at `ma`: present-day positions on it go to
 * their positions then. A plate (or one it hangs from) with no rotation for
 * the time stays where it is, as in GPlates.
 */
export function totalRotation(
  model: RotationModel,
  plate: number,
  ma: number,
  cache?: Map<number, Quat>,
): Quat {
  const seen = new Set<number>()
  const chain: Quat[] = []
  let p = plate
  let start: Quat = IDENTITY
  while (p !== 0) {
    const cached = cache?.get(p)
    if (cached) {
      start = cached
      break
    }
    if (seen.has(p)) throw new Error(`Rotation model loops at plate ${p}`)
    seen.add(p)
    const r = relativeRotation(model, p, ma)
    if (!r) break
    chain.push(r.q)
    p = r.fixed
  }
  // Compose from the anchor outwards: total(plate) = total(fixed) ∘ relative(plate).
  let q = start
  for (let i = chain.length - 1; i >= 0; i--) q = multiply(q, chain[i])
  cache?.set(plate, q)
  return q
}
