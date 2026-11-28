import { useState } from 'react'

/**
 * The value, or while it is undefined (the next request is loading) the last
 * one it had, so a map layer keeps its old data on screen instead of blanking.
 */
export function useLastDefined<T>(value: T | undefined): T | undefined {
  const [last, setLast] = useState(value)
  if (value !== undefined && value !== last) setLast(value)
  return value ?? last
}
