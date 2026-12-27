import { useRef, useState, type Key, type ReactNode } from 'react'
import { flushSync } from 'react-dom'

/** How many more each press of the button shows. */
const STEP = 50

/**
 * A list that starts with its first few items, and a button for more. The
 * focus moves on to the first new item, as the button moves down (or goes).
 * Give it a `key` that changes with what is listed, so another list starts
 * short again.
 */
export function MoreList<T>({
  items,
  first,
  itemKey,
  children,
}: {
  items: T[]
  /** How many show at first. */
  first: number
  itemKey: (item: T) => Key
  /** One item's content. */
  children: (item: T) => ReactNode
}) {
  const [shown, setShown] = useState(first)
  const list = useRef<HTMLUListElement>(null)
  const left = items.length - shown

  function showMore() {
    flushSync(() => setShown(shown + STEP))
    const added = list.current?.children[shown] as HTMLElement | undefined
    if (!added) return
    const target = added.querySelector<HTMLElement>('a, button') ?? added
    if (target === added) added.tabIndex = -1
    target.focus()
  }

  return (
    <>
      <ul className="item-list" ref={list}>
        {items.slice(0, shown).map((x) => (
          <li key={itemKey(x)}>{children(x)}</li>
        ))}
      </ul>
      {left > 0 && (
        <button className="show-more" onClick={showMore}>
          {left <= STEP ? `Show ${left} more` : `Show ${STEP} more of ${left}`}
        </button>
      )}
    </>
  )
}
