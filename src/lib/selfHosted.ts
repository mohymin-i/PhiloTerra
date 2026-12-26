/** Helpers for the app's own datasets in public/data. */
import { fetchFile } from './fetcher'

/** URL of a file in public/data, resolved against the page so it works under any base path. */
export function dataUrl(path: string): string {
  return new URL(`${import.meta.env.BASE_URL}data/${path}`, window.location.href).href
}

/**
 * Runs `load` on first use and shares its result. A failed load is
 * forgotten, so the next call (a panel's "Try again") really retries
 * instead of replaying the old error.
 */
export function loadOnce<T>(load: () => Promise<T>): () => Promise<T> {
  let pending: Promise<T> | null = null
  return () => {
    if (!pending) {
      const p = load()
      pending = p
      p.catch(() => {
        if (pending === p) pending = null
      })
    }
    return pending
  }
}

/** Bytes of a gzipped file in public/data (a server may already have unzipped it). */
export async function gunzipped(path: string): Promise<ArrayBuffer> {
  const bytes = await fetchFile(dataUrl(path))
  const head = new Uint8Array(bytes, 0, 2)
  if (head[0] !== 0x1f || head[1] !== 0x8b) return bytes
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Response(stream).arrayBuffer()
}
