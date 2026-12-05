/**
 * The deep-time surface as elevation tiles, drawn in the browser from the
 * 1° map of the moment shown (Terrarium-encoded, so MapLibre tints and
 * shades them). Heights between grid points are bilinear: no detail is
 * added that the maps don't have.
 */
import { sampleMap } from '../../deeptime/paleoMap'
import { encodeTerrarium, mercatorLatitude } from '../../map/terrarium'

export const TILE_SIZE = 256
/** Past this zoom MapLibre stretches the last tiles: a 1° map has nothing finer to show. */
export const MAX_TILE_ZOOM = 5

export function renderTile(
  heights: Float32Array,
  z: number,
  x: number,
  y: number,
): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(TILE_SIZE * TILE_SIZE * 4)
  const scale = 2 ** z
  const lons = new Float64Array(TILE_SIZE)
  for (let px = 0; px < TILE_SIZE; px++)
    lons[px] = ((x + (px + 0.5) / TILE_SIZE) / scale) * 360 - 180
  for (let py = 0; py < TILE_SIZE; py++) {
    const lat = mercatorLatitude((y + (py + 0.5) / TILE_SIZE) / scale)
    for (let px = 0; px < TILE_SIZE; px++) {
      encodeTerrarium(sampleMap(heights, lat, lons[px]), out, 4 * (py * TILE_SIZE + px))
    }
  }
  return out
}

/** A tile's pixels as a PNG, which MapLibre decodes like any tile. */
export async function tilePng(pixels: Uint8ClampedArray<ArrayBuffer>): Promise<ArrayBuffer> {
  const canvas = new OffscreenCanvas(TILE_SIZE, TILE_SIZE)
  const context = canvas.getContext('2d')
  if (!context) throw new Error("This browser can't draw map tiles")
  context.putImageData(new ImageData(pixels, TILE_SIZE, TILE_SIZE), 0, 0)
  return (await canvas.convertToBlob({ type: 'image/png' })).arrayBuffer()
}
