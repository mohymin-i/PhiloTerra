import { deflateRawSync } from 'node:zlib'
import { expect, it } from 'vitest'
import { zipEntries } from './zip.ts'

/** A zip of one deflated file that says it unpacks to `size` bytes. */
function zipOf(name: string, content: Buffer, size = content.length): Buffer {
  const data = deflateRawSync(content)
  const local = Buffer.alloc(30)
  local.writeUInt32LE(0x04034b50, 0)
  local.writeUInt16LE(name.length, 26)
  const entry = Buffer.alloc(46)
  entry.writeUInt32LE(0x02014b50, 0)
  entry.writeUInt16LE(8, 10)
  entry.writeUInt32LE(data.length, 20)
  entry.writeUInt32LE(size, 24)
  entry.writeUInt16LE(name.length, 28)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(1, 10)
  end.writeUInt32LE(30 + name.length + data.length, 16)
  return Buffer.concat([local, Buffer.from(name), data, entry, Buffer.from(name), end])
}

it('reads a file, and stops at one that unpacks to more than it says', () => {
  const content = Buffer.alloc(100_000, 'a')
  const [file] = zipEntries(zipOf('a.txt', content))
  expect(file.name).toBe('a.txt')
  expect(file.read().equals(content)).toBe(true)
  expect(() => zipEntries(zipOf('a.txt', content, 1000))[0].read()).toThrow()
  expect(() => zipEntries(zipOf('a.txt', content, 200_000))[0].read()).toThrow(/size/)
})
