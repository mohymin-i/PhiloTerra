import { useCallback, useEffect, useState } from 'react'

export interface QueryResult<T> {
  data?: T
  error?: unknown
  loading: boolean
  /** Run the request again (e.g. after a dropped connection). */
  retry?: () => void
}

/**
 * Runs an async request identified by `key` (null = don't run). The key must
 * capture every input of `fn`; caching lives in src/lib/fetcher.ts (which
 * never caches failures, so `retry` really goes back to the network).
 */
export function useQuery<T>(key: string | null, fn: () => Promise<T>): QueryResult<T> {
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState<{ id: string | null; data?: T; error?: unknown }>({
    id: null,
  })
  const id = key === null ? null : `${key}#${attempt}`

  useEffect(() => {
    if (id === null) return
    let cancelled = false
    fn().then(
      (data) => !cancelled && setState({ id, data }),
      (error: unknown) => !cancelled && setState({ id, error }),
    )
    return () => {
      cancelled = true
    }
    // `id` identifies the request; `fn` is recreated every render.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  const retry = useCallback(() => setAttempt((a) => a + 1), [])
  const current = state.id === id
  return {
    data: current ? state.data : undefined,
    error: current ? state.error : undefined,
    loading: id !== null && !current,
    retry,
  }
}
