/**
 * Checks a download against the SHA-256 it had when the data was last built,
 * before anything opens it: a changed file could hold false figures, and
 * some formats (HDF5) can name other files on this computer to read from.
 */
import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { pipeline } from 'node:stream/promises'

export async function checkSha256(file: string, expected: string): Promise<void> {
  const hash = createHash('sha256')
  await pipeline(createReadStream(file), hash)
  const actual = hash.digest('hex')
  if (actual !== expected)
    throw new Error(
      `${file} isn't the file this build was made for: its SHA-256 is ${actual}, not ${expected}`,
    )
}
