/** A square tile's pixels as a PNG, which MapLibre decodes like any tile. */
export async function tilePng(pixels: Uint8ClampedArray<ArrayBuffer>): Promise<ArrayBuffer> {
  const size = Math.sqrt(pixels.length / 4)
  const canvas = new OffscreenCanvas(size, size)
  const context = canvas.getContext('2d')
  if (!context) throw new Error("This browser can't draw map tiles")
  context.putImageData(new ImageData(pixels, size, size), 0, 0)
  return (await canvas.convertToBlob({ type: 'image/png' })).arrayBuffer()
}
