import { useEffect } from 'react'
import { useSettledValue } from '../lib/useSettledValue'
import { useAppStore } from '../state/store'
import { useWorldStore } from '../worlds/store'

/** How long the timeline rests on a moment before it counts as a step to undo. */
const REST_MS = 600

/** What a key press asks of the time history, if anything. */
export function historyCommand(e: {
  key: string
  metaKey: boolean
  ctrlKey: boolean
  shiftKey: boolean
  altKey: boolean
}): 'undo' | 'redo' | null {
  // ⌘ on Apple devices, Ctrl elsewhere; Ctrl+Y is redo on Windows.
  if (!(e.metaKey || e.ctrlKey) || e.altKey) return null
  const key = e.key.toLowerCase()
  if (key === 'z') return e.shiftKey ? 'redo' : 'undo'
  if (key === 'y' && e.ctrlKey && !e.metaKey && !e.shiftKey) return 'redo'
  return null
}

/** Whether a key press goes to something that keeps its own undo (a text box). */
function editsText(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable || target instanceof HTMLTextAreaElement) return true
  return (
    target instanceof HTMLInputElement &&
    !['range', 'checkbox', 'radio', 'button'].includes(target.type)
  )
}

/**
 * Records the moments the timeline rests on, and steps through them with
 * ⌘Z and ⇧⌘Z (Ctrl+Z, Ctrl+Shift+Z or Ctrl+Y elsewhere).
 */
export function useTimeHistory() {
  const year = useAppStore((s) => s.year)
  const settled = useSettledValue(year, REST_MS)
  useEffect(() => useAppStore.getState().recordTime(settled), [settled])

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const command = historyCommand(e)
      if (!command || e.defaultPrevented || editsText(e.target)) return
      // An invented world covers the Earth: its keys are its own.
      if (useWorldStore.getState().world.status === 'open') return
      const { undoTime, redoTime } = useAppStore.getState()
      e.preventDefault()
      if (command === 'undo') undoTime()
      else redoTime()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}
