/**
 * Reads a zip archive held in memory: its file names, and any file's bytes
 * (stored or deflated, the two methods zip tools write).
 */
import { inflateRawSync } from 'node:zlib'

export interface ZipEntry {
  name: string
  read: () => Buffer
}

export function zipEntries(zip: Buffer): ZipEntry[] {
  let end = zip.length - 22
  while (end >= 0 && zip.readUInt32LE(end) !== 0x06054b50) end--
  if (end < 0) throw new Error('Not a zip archive')
  const entries: ZipEntry[] = []
  let at = zip.readUInt32LE(end + 16)
  for (let i = zip.readUInt16LE(end + 10); i > 0; i--) {
    if (zip.readUInt32LE(at) !== 0x02014b50) throw new Error('Damaged zip directory')
    const method = zip.readUInt16LE(at + 10)
    const size = zip.readUInt32LE(at + 20)
    const nameLength = zip.readUInt16LE(at + 28)
    const extraLength = zip.readUInt16LE(at + 30)
    const commentLength = zip.readUInt16LE(at + 32)
    const local = zip.readUInt32LE(at + 42)
    const name = zip.toString('utf8', at + 46, at + 46 + nameLength)
    entries.push({
      name,
      read() {
        if (zip.readUInt32LE(local) !== 0x04034b50) throw new Error(`Damaged zip entry: ${name}`)
        const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28)
        const data = zip.subarray(start, start + size)
        if (method === 0) return Buffer.from(data)
        if (method === 8) return inflateRawSync(data)
        throw new Error(`${name}: unsupported zip compression method ${method}`)
      },
    })
    at += 46 + nameLength + extraLength + commentLength
  }
  return entries
}
