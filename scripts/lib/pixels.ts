/** Working with images as grids of pixels, row by row. */

/** For each pixel, the nearest one set in `mask`, by passing it on from neighbour to neighbour. */
export function nearest(mask: Uint8Array, width: number) {
  const height = mask.length / width
  const index = new Int32Array(mask.length).fill(-1)
  for (let i = 0; i < mask.length; i++) if (mask[i]) index[i] = i
  const squared = (i: number, to: number) => {
    const dx = (i % width) - (to % width)
    const dy = Math.floor(i / width) - Math.floor(to / width)
    return dx * dx + dy * dy
  }
  const best = new Float64Array(mask.length).fill(Infinity)
  for (let i = 0; i < mask.length; i++) if (mask[i]) best[i] = 0
  const offer = (i: number, x: number, y: number) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return
    const to = index[y * width + x]!
    if (to < 0 || to === index[i]) return
    const d = squared(i, to)
    if (d < best[i]!) {
      best[i] = d
      index[i] = to
    }
  }
  // Down then up, each row swept both ways (8SSED).
  for (const step of [1, -1]) {
    for (let row = 0; row < height; row++) {
      const y = step > 0 ? row : height - 1 - row
      for (let x = 0; x < width; x++) {
        const i = y * width + x
        for (const dx of [-1, 0, 1]) offer(i, x + dx, y - step)
        offer(i, x - 1, y)
      }
      for (let x = width - 1; x >= 0; x--) offer(y * width + x, x + 1, y)
    }
  }
  return { index, distance: (i: number) => Math.sqrt(best[i]!) }
}

/** The pixels of `value` that a disc of `radius` lying wholly on that value can cover. */
export function opened(
  values: Int8Array,
  value: number,
  radius: number,
  width: number,
): Uint8Array {
  const toOther = nearest(
    Uint8Array.from(values, (v) => (v === value ? 0 : 1)),
    width,
  )
  const middles = Uint8Array.from(values, (_, i) => (toOther.distance(i) > radius ? 1 : 0))
  const toMiddle = nearest(middles, width)
  return Uint8Array.from(values, (_, i) => (toMiddle.distance(i) <= radius ? 1 : 0))
}

/** The connected groups of pixels set in `mask`, touching at an edge. */
export function components(mask: Uint8Array, width: number): number[][] {
  const left = Uint8Array.from(mask)
  const groups: number[][] = []
  for (let start = 0; start < left.length; start++) {
    if (!left[start]) continue
    left[start] = 0
    const group = [start]
    for (let k = 0; k < group.length; k++) {
      const i = group[k]!
      const x = i % width
      for (const j of [x > 0 ? i - 1 : -1, x < width - 1 ? i + 1 : -1, i - width, i + width]) {
        if (j < 0 || j >= left.length || !left[j]) continue
        left[j] = 0
        group.push(j)
      }
    }
    groups.push(group)
  }
  return groups
}
