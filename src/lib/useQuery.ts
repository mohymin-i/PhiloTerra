import { useEffect, useState } from 'react'

export interface QueryResult<T> {
  data?: T
  error?: unknown
  loading: boolean
}

/**
 * Runs an async request identified by `key` (null = don't run). The key must
 * capture every input of `fn`; caching lives in src/lib/fetcher.ts.
 */
export function useQuery<T>(key: string | null, fn: () => Promise<T>): QueryResult<T> {
  const [state, setState] = useState<{ key: string | null; data?: T; error?: unknown }>({
    key: null,
  })

  useEffect(() => {
    if (key === null) return
    let cancelled = false
    fn().then(
      (data) => !cancelled && setState({ key, data }),
      (error: unknown) => !cancelled && setState({ key, error }),
    )
    return () => {
      cancelled = true
    }
    // `key` identifies the request; `fn` is recreated every render.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  const current = state.key === key
  return {
    data: current ? state.data : undefined,
    error: current ? state.error : undefined,
    loading: key !== null && !current,
  }
}
