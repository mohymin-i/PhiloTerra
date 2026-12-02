/**
 * Seeded 3D simplex noise (after Stefan Gustavson's public-domain version)
 * and fractal sums of it. Worlds sample it at points on the unit sphere, so
 * there are no seams at the antimeridian or pinching at the poles.
 */
import type { Random } from './random'

/** Smooth noise in roughly [-1, 1]. */
export type Noise3 = (x: number, y: number, z: number) => number

const GRAD = [
  [1, 1, 0],
  [-1, 1, 0],
  [1, -1, 0],
  [-1, -1, 0],
  [1, 0, 1],
  [-1, 0, 1],
  [1, 0, -1],
  [-1, 0, -1],
  [0, 1, 1],
  [0, -1, 1],
  [0, 1, -1],
  [0, -1, -1],
]
const F3 = 1 / 3
const G3 = 1 / 6

export function simplexNoise(random: Random): Noise3 {
  const p = new Uint8Array(256)
  for (let i = 0; i < 256; i++) p[i] = i
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    const t = p[i]
    p[i] = p[j]
    p[j] = t
  }
  const perm = new Uint8Array(512)
  const gradIndex = new Uint8Array(512)
  for (let i = 0; i < 512; i++) {
    perm[i] = p[i & 255]
    gradIndex[i] = perm[i] % 12
  }

  const corner = (g: number, x: number, y: number, z: number) => {
    let t = 0.6 - x * x - y * y - z * z
    if (t < 0) return 0
    t *= t
    const grad = GRAD[g]
    return t * t * (grad[0] * x + grad[1] * y + grad[2] * z)
  }

  return (xin, yin, zin) => {
    const s = (xin + yin + zin) * F3
    const i = Math.floor(xin + s)
    const j = Math.floor(yin + s)
    const k = Math.floor(zin + s)
    const t = (i + j + k) * G3
    const x0 = xin - (i - t)
    const y0 = yin - (j - t)
    const z0 = zin - (k - t)

    // Which of the six tetrahedra of the skewed cube the point is in: the
    // second corner steps along the largest offset, the third along the two
    // largest. (Plain assignments: this runs for every pixel of a tile.)
    let i1 = 0
    let j1 = 0
    let k1 = 0
    let i2 = 1
    let j2 = 1
    let k2 = 1
    if (x0 >= y0) {
      if (y0 >= z0) {
        i1 = 1
        k2 = 0
      } else if (x0 >= z0) {
        i1 = 1
        j2 = 0
      } else {
        k1 = 1
        j2 = 0
      }
    } else if (y0 < z0) {
      k1 = 1
      i2 = 0
    } else if (x0 < z0) {
      j1 = 1
      i2 = 0
    } else {
      j1 = 1
      k2 = 0
    }

    const ii = i & 255
    const jj = j & 255
    const kk = k & 255
    const g0 = gradIndex[ii + perm[jj + perm[kk]]]
    const g1 = gradIndex[ii + i1 + perm[jj + j1 + perm[kk + k1]]]
    const g2 = gradIndex[ii + i2 + perm[jj + j2 + perm[kk + k2]]]
    const g3 = gradIndex[ii + 1 + perm[jj + 1 + perm[kk + 1]]]

    return (
      32 *
      (corner(g0, x0, y0, z0) +
        corner(g1, x0 - i1 + G3, y0 - j1 + G3, z0 - k1 + G3) +
        corner(g2, x0 - i2 + 2 * G3, y0 - j2 + 2 * G3, z0 - k2 + 2 * G3) +
        corner(g3, x0 - 1 + 3 * G3, y0 - 1 + 3 * G3, z0 - 1 + 3 * G3))
    )
  }
}

/**
 * Fractal noise: `octaves` layers, each `lacunarity` times finer and `gain`
 * times weaker than the last, normalised back to roughly [-1, 1].
 */
export function fbm(
  noise: Noise3,
  x: number,
  y: number,
  z: number,
  octaves: number,
  lacunarity = 2,
  gain = 0.5,
): number {
  let sum = 0
  let amplitude = 1
  let total = 0
  let f = 1
  for (let o = 0; o < octaves; o++) {
    sum += amplitude * noise(x * f, y * f, z * f)
    total += amplitude
    amplitude *= gain
    f *= lacunarity
  }
  return total ? sum / total : 0
}
