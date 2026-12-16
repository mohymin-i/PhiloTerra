import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'

/** How long a press must be held to go ahead. */
const HOLD_MS = 900
/** How long "Hold to …" shows after a press too short to count. */
const HINT_MS = 2000

type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'> & {
  /** Runs once a press (pointer, Enter or Space) has been held for HOLD_MS. */
  onConfirm: () => void
  /**
   * Runs for a click that came with no press to hold, as from a screen
   * reader or switch access: ask another way, or just go ahead.
   */
  onClickInstead: () => void
  /** What holding does, for the hint after a short press: "delete the note". */
  action: string
  children: ReactNode
}

/**
 * A button for something that can't be undone, which goes ahead only when
 * held: the button fills from the left as it is held (index.css), and
 * letting go before it is full stops, with a hint to hold it. The timer, not
 * the fill, decides, so it works the same with motion turned off.
 */
export function HoldButton({
  onConfirm,
  onClickInstead,
  action,
  className,
  children,
  ...rest
}: Props) {
  const [holding, setHolding] = useState(false)
  const [hint, setHint] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const hintTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  /** A press is under way (so the click it ends with is its own, not a screen reader's). */
  const pressed = useRef(false)
  /** The pointer is down on it (a lifted finger still leaves it before the click). */
  const down = useRef(false)
  const held = useRef(false)
  // Read when the timer fires, so a re-render mid-press doesn't run a stale one.
  const confirm = useRef(onConfirm)
  useEffect(() => {
    confirm.current = onConfirm
  })
  useEffect(
    () => () => {
      clearTimeout(timer.current)
      clearTimeout(hintTimer.current)
    },
    [],
  )

  const start = () => {
    clearTimeout(hintTimer.current)
    setHint(false)
    held.current = true
    setHolding(true)
    timer.current = setTimeout(() => {
      held.current = false
      setHolding(false)
      confirm.current()
    }, HOLD_MS)
  }
  /** Let go: if it wasn't held long enough, say how it works (unless the press was abandoned). */
  const stop = (explain: boolean) => {
    if (!held.current) return
    held.current = false
    clearTimeout(timer.current)
    setHolding(false)
    if (!explain) return
    setHint(true)
    hintTimer.current = setTimeout(() => setHint(false), HINT_MS)
  }
  const isPressKey = (key: string) => key === 'Enter' || key === ' '

  return (
    <span className="hold">
      <button
        {...rest}
        className={['hold-button', className].filter(Boolean).join(' ')}
        data-holding={holding || undefined}
        onPointerDown={(e) => {
          if (e.button !== 0 || !e.isPrimary) return
          pressed.current = true
          down.current = true
          start()
        }}
        onPointerUp={() => {
          down.current = false
          stop(true)
        }}
        // Sliding off it, or a scroll taking the touch, lets go without a click to
        // follow. A finger lifted from a touchscreen leaves it too, but after
        // pointerup and before its click, which is still the press's own.
        onPointerLeave={() => {
          if (!down.current) return
          down.current = false
          pressed.current = false
          stop(false)
        }}
        onPointerCancel={() => {
          down.current = false
          pressed.current = false
          stop(false)
        }}
        onBlur={() => stop(false)}
        // A long press on a phone would otherwise open the page's menu.
        onContextMenu={(e) => e.preventDefault()}
        onKeyDown={(e) => {
          if (!isPressKey(e.key)) return
          // Holding the key is the press, so it mustn't click as well.
          e.preventDefault()
          if (!e.repeat) start()
        }}
        onKeyUp={(e) => {
          if (!isPressKey(e.key)) return
          e.preventDefault()
          stop(true)
        }}
        onClick={() => {
          if (pressed.current) pressed.current = false
          else onClickInstead()
        }}
      >
        {children}
      </button>
      <span className="hold-hint" role="status">
        {hint ? `Hold to ${action}` : ''}
      </span>
    </span>
  )
}
