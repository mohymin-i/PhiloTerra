import { useEffect, useState } from 'react'

/**
 * The value, but only after it has stopped changing for `delayMs`. Used so
 * expensive views (place panels) follow the time slider once it rests
 * instead of recomputing on every step of a drag.
 */
export function useSettledValue<T>(value: T, delayMs = 250): T {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    if (Object.is(value, settled)) return
    const t = setTimeout(() => setSettled(value), delayMs)
    return () => clearTimeout(t)
  }, [value, settled, delayMs])
  return settled
}
