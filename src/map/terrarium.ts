/**
 * Elevation tiles drawn in the browser (invented worlds, deep time): Web
 * Mercator geometry and the Terrarium encoding MapLibre's raster-dem
 * sources read, so it can shade relief and tint by height itself.
 */

/** Latitude of a point `t` (0 top – 1 bottom) down the Web Mercator square. */
export function mercatorLatitude(t: number): number {
  return (Math.atan(Math.sinh(Math.PI * (1 - 2 * t))) * 180) / Math.PI
}

/** Terrarium: height + 32768 m spread over red (×256), green (×1) and blue (×1/256). */
export function encodeTerrarium(metres: number, out: Uint8ClampedArray, offset: number): void {
  const v = Math.max(0, Math.min(65535.99, metres + 32768))
  out[offset] = Math.floor(v / 256)
  out[offset + 1] = Math.floor(v) % 256
  out[offset + 2] = Math.floor((v - Math.floor(v)) * 256)
  out[offset + 3] = 255
}

export function decodeTerrarium(r: number, g: number, b: number): number {
  return r * 256 + g + b / 256 - 32768
}
