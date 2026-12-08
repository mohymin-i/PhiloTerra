/** For tests, which run under Node: the deep-time atlas read from public/data. */
import { data, fs } from '../worlds/testData'
import { createAtlas } from './atlas'

const read = (path: string) => fs.readFileSync(data(path))

export const testAtlas = createAtlas({
  json: async (path) => JSON.parse(new TextDecoder().decode(read(path))),
  binary: async (path) => {
    const stream = new Blob([read(path) as Uint8Array<ArrayBuffer>]).stream()
    return new Response(stream.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  },
})
