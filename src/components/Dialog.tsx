import { useEffect, useId, useRef, type ReactNode } from 'react'
import { setOriginFrom } from '../lib/menuOrigin'
import { CloseIcon } from './icons'

/**
 * A modal dialog on the browser's own <dialog>: it keeps focus inside, makes
 * the page behind inert and closes on Escape. It also closes with its ×
 * button or a press on the dimmed page around it. It grows out of the
 * button that opened it; on phones it fills the screen (index.css).
 */
export function Dialog({
  title,
  onClose,
  children,
  className = '',
}: {
  title: string
  onClose: () => void
  children: ReactNode
  className?: string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  // Where a press began: a drag from inside that ends on the backdrop isn't a press on it.
  const pressedOn = useRef<EventTarget | null>(null)

  useEffect(() => {
    const dialog = ref.current!
    const before = document.activeElement
    dialog.showModal()
    // It grows out of what opened it (on phones it slides up instead: index.css).
    if (before && before !== document.body) setOriginFrom(dialog, before)
    return () => {
      dialog.close()
      // Back to what opened it, for keyboard and screen-reader users.
      if (before instanceof HTMLElement) before.focus()
    }
  }, [])

  return (
    <dialog
      ref={ref}
      className={`dialog ${className}`}
      aria-labelledby={titleId}
      // Escape: closed by the owner, which unmounts the dialog.
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      // The browser may also close it without asking first (Escape with no press since it
      // opened skips the cancel event): the owner must hear of that too, or its button would
      // stay "open". The event comes a moment later, so not if the dialog has gone by then
      // (its owner took it away) or is open again (StrictMode's second run of the effect).
      onClose={(e) => {
        if (e.currentTarget.isConnected && !e.currentTarget.open) onClose()
      }}
      onPointerDown={(e) => (pressedOn.current = e.target)}
      onClick={(e) => {
        // The dialog element itself is only hit on its backdrop: its content fills it.
        if (e.target === e.currentTarget && pressedOn.current === e.currentTarget) onClose()
      }}
    >
      <div className="dialog-frame">
        <header className="dialog-header">
          <h2 id={titleId}>{title}</h2>
          <button className="icon-button" aria-label="Close" onClick={onClose}>
            <CloseIcon />
          </button>
        </header>
        <div className="dialog-body">{children}</div>
      </div>
    </dialog>
  )
}

/** A titled part of a dialog, ruled off from the one before. */
export function DialogSection({ title, children }: { title: string; children: ReactNode }) {
  const id = useId()
  return (
    <section className="dialog-section" aria-labelledby={id}>
      <h3 id={id}>{title}</h3>
      {children}
    </section>
  )
}
