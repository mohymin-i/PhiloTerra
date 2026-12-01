import { useEffect, useRef, useState } from 'react'

/**
 * The value, updated at most once every `intervalMs` while it keeps changing
 * (and always to its latest value in the end). Unlike `useSettledValue`, it
 * doesn't wait for the changes to stop: a world's history, arriving frame
 * by frame, is shown as it forms without asking for tiles on every frame.
 */
export function useThrottledValue<T>(value: T, intervalMs: number): T {
  const [shown, setShown] = useState(value)
  const last = useRef(0)
  useEffect(() => {
    if (Object.is(value, shown)) return
    const wait = Math.max(0, last.current + intervalMs - Date.now())
    const t = setTimeout(() => {
      last.current = Date.now()
      setShown(value)
    }, wait)
    return () => clearTimeout(t)
  }, [value, shown, intervalMs])
  return shown
}
