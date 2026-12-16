import { useId, type KeyboardEvent, type ReactNode } from 'react'
import { mod } from '../lib/math'
import { useGlide } from '../lib/useGlide'

/**
 * Tabs as WAI-ARIA describes them: the chosen tab is the one in the Tab
 * order, and the arrow keys (with Home and End) move between tabs, showing
 * each. The chosen tab's content follows the row of tabs.
 */
export function Tabs<T extends string>({
  label,
  tabs,
  selected,
  onSelect,
  children,
}: {
  label: string
  tabs: readonly { id: T; label: string }[]
  selected: T
  onSelect: (id: T) => void
  /** The chosen tab's content. */
  children: ReactNode
}) {
  const base = useId()
  const tabId = (id: T) => `${base}-tab-${id}`
  const panelId = `${base}-panel`
  // The chosen tab's underline glides to the next one chosen.
  const row = useGlide<HTMLDivElement>(selected)

  function onKeyDown(e: KeyboardEvent) {
    const i = tabs.findIndex((t) => t.id === selected)
    const moves: Record<string, number> = {
      ArrowRight: i + 1,
      ArrowLeft: i - 1,
      Home: 0,
      End: tabs.length - 1,
    }
    if (!(e.key in moves)) return
    e.preventDefault()
    const next = tabs[mod(moves[e.key], tabs.length)].id
    onSelect(next)
    document.getElementById(tabId(next))?.focus()
  }

  return (
    <>
      <div className="tabs" role="tablist" aria-label={label} onKeyDown={onKeyDown} ref={row}>
        {tabs.map((t) => (
          <button
            key={t.id}
            id={tabId(t.id)}
            type="button"
            role="tab"
            aria-selected={t.id === selected}
            aria-controls={panelId}
            tabIndex={t.id === selected ? 0 : -1}
            onClick={() => onSelect(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>
      {/* In the Tab order, as a panel may have nothing in it to focus. */}
      <div
        className="tab-panel"
        id={panelId}
        role="tabpanel"
        aria-labelledby={tabId(selected)}
        tabIndex={0}
      >
        {children}
      </div>
    </>
  )
}
