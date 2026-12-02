/**
 * Seeded randomness for invented worlds: the same seed always builds the same
 * world. A string seed is hashed (cyrb128) into the state of a small, fast
 * generator (sfc32). Both are public domain (bryc, Chris Doty-Humphrey).
 */

/** Uniform numbers in [0, 1), like Math.random. */
export type Random = () => number

/** Four 32-bit hashes of a string (cyrb128). */
export function hashSeed(seed: string): [number, number, number, number] {
  let h1 = 1779033703
  let h2 = 3144134277
  let h3 = 1013904242
  let h4 = 2773480762
  for (let i = 0; i < seed.length; i++) {
    const k = seed.charCodeAt(i)
    h1 = h2 ^ Math.imul(h1 ^ k, 597399067)
    h2 = h3 ^ Math.imul(h2 ^ k, 2869860233)
    h3 = h4 ^ Math.imul(h3 ^ k, 951274213)
    h4 = h1 ^ Math.imul(h4 ^ k, 2716044179)
  }
  h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067)
  h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233)
  h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213)
  h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179)
  h1 ^= h2 ^ h3 ^ h4
  h2 ^= h1
  h3 ^= h1
  h4 ^= h1
  return [h1 >>> 0, h2 >>> 0, h3 >>> 0, h4 >>> 0]
}

/** sfc32: a small chaotic generator with a 128-bit state. */
function sfc32(a: number, b: number, c: number, d: number): Random {
  return () => {
    a |= 0
    b |= 0
    c |= 0
    d |= 0
    const t = (((a + b) | 0) + d) | 0
    d = (d + 1) | 0
    a = b ^ (b >>> 9)
    b = (c + (c << 3)) | 0
    c = (c << 21) | (c >>> 11)
    c = (c + t) | 0
    return (t >>> 0) / 4294967296
  }
}

/**
 * A generator for a seed. Sub-seeds such as "Veln/plates" give independent
 * streams, so adding a random draw to one step of the build doesn't reshuffle
 * every later step.
 */
export function seededRandom(seed: string): Random {
  const next = sfc32(...hashSeed(seed))
  // sfc32's first outputs are correlated with its state; skip them.
  for (let i = 0; i < 12; i++) next()
  return next
}

export function randomBetween(random: Random, min: number, max: number): number {
  return min + random() * (max - min)
}

/** A point drawn uniformly on the unit sphere. */
export function randomUnitVector(random: Random): [number, number, number] {
  const z = 2 * random() - 1
  const theta = 2 * Math.PI * random()
  const r = Math.sqrt(1 - z * z)
  return [r * Math.cos(theta), r * Math.sin(theta), z]
}
