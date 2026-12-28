import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { checkSha256 } from './checksum.ts'

let folder: string
beforeAll(() => {
  folder = mkdtempSync(join(tmpdir(), 'checksum-'))
  writeFileSync(join(folder, 'abc'), 'abc')
})
afterAll(() => rmSync(folder, { recursive: true }))

it('passes the file it was given the hash of, and no other', async () => {
  const abc = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
  await checkSha256(join(folder, 'abc'), abc)
  await expect(checkSha256(join(folder, 'abc'), abc.replace('b', 'c'))).rejects.toThrow(/SHA-256/)
})
