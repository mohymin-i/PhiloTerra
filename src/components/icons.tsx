/**
 * The app's few icons: simple line drawings in the text colour, 20px on a
 * 24px grid, hidden from screen readers (their buttons carry the words).
 */
import { useId, type ReactNode } from 'react'

function Icon({ children, size = 20 }: { children: ReactNode; size?: number }) {
  return (
    <svg
      className="icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="square"
    >
      {children}
    </svg>
  )
}

export function GearIcon() {
  return (
    <Icon>
      <circle cx="12" cy="12" r="3.2" />
      <path d="M12 2.5v2.6M12 18.9v2.6M21.5 12h-2.6M5.1 12H2.5M18.7 5.3l-1.8 1.8M7.1 16.9l-1.8 1.8M18.7 18.7l-1.8-1.8M7.1 7.1 5.3 5.3" />
      <circle cx="12" cy="12" r="6.6" />
    </Icon>
  )
}

/** Stacked sheets, for the map's layers. */
export function LayersIcon() {
  return (
    <Icon size={18}>
      <path d="M12 3 2.5 8 12 13l9.5-5z" strokeLinejoin="round" />
      <path d="m2.5 12 9.5 5 9.5-5M2.5 16l9.5 5 9.5-5" strokeLinejoin="round" />
    </Icon>
  )
}

/** A compass, for Explore. */
export function CompassIcon() {
  return (
    <Icon size={18}>
      <circle cx="12" cy="12" r="9" />
      <path d="m15.5 8.5-2 5-5 2 2-5z" strokeLinejoin="round" />
    </Icon>
  )
}

export function SearchIcon() {
  return (
    <Icon size={18}>
      <circle cx="10.5" cy="10.5" r="6" />
      <path d="m15 15 5.5 5.5" />
    </Icon>
  )
}

export function CloseIcon() {
  return (
    <Icon size={18}>
      <path d="M6 6l12 12M18 6 6 18" />
    </Icon>
  )
}

/** A curved arrow turning back, for Undo. */
export function UndoIcon() {
  return (
    <Icon size={18}>
      <path d="M9 14 4 9l5-5" strokeLinejoin="round" />
      <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
    </Icon>
  )
}

/** A curved arrow turning forward, for Redo. */
export function RedoIcon() {
  return (
    <Icon size={18}>
      <path d="m15 14 5-5-5-5" strokeLinejoin="round" />
      <path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13" />
    </Icon>
  )
}

/** A chevron pointing down (hide) or up (show). */
export function ChevronIcon({ up = false }: { up?: boolean }) {
  return (
    <Icon size={18}>
      <path d={up ? 'm6 15 6-6 6 6' : 'm6 9 6 6 6-6'} strokeLinejoin="round" />
    </Icon>
  )
}

/** A head and shoulders, for the account. */
export function PersonIcon() {
  return (
    <Icon>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21v-1.5a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6V21" />
    </Icon>
  )
}

/** A bookmark ribbon, filled once saved. */
const BOOKMARK = 'M6.5 3.5h11v17L12 16l-5.5 4.5z'
/** A liquid's surface, two waves wider than the icon so it can slide one wave along (index.css). */
const LIQUID = 'M-12 0q3-1.4 6 0t6 0t6 0t6 0t6 0t6 0t6 0t6 0V26H-12z'

/**
 * A bookmark, filled when the article is saved: the fill rises inside the
 * outline like a liquid, its surface rippling, and drains away when it is
 * taken out (index.css).
 */
export function BookmarkIcon({ filled = false }: { filled?: boolean }) {
  const inside = useId()
  return (
    <Icon size={18}>
      <clipPath id={inside}>
        <path d={BOOKMARK} />
      </clipPath>
      <g clipPath={`url(#${inside})`}>
        <g className="liquid-level" data-full={filled || undefined}>
          <path className="liquid" d={LIQUID} fill="currentColor" stroke="none" />
        </g>
      </g>
      <path d={BOOKMARK} strokeLinejoin="round" />
    </Icon>
  )
}

/** An open book, for Stories. */
export function BookIcon() {
  return (
    <Icon size={18}>
      <path
        d="M12 6.5C9.5 4.8 6.5 4.3 3 4.5v13.5c3.5-.2 6.5.3 9 2 2.5-1.7 5.5-2.2 9-2V4.5c-3.5-.2-6.5.3-9 2zM12 6.5V20"
        strokeLinejoin="round"
      />
    </Icon>
  )
}

export function PlayIcon() {
  return (
    <Icon size={18}>
      <path d="M7 4.5v15l12-7.5z" strokeLinejoin="round" />
    </Icon>
  )
}

export function PauseIcon() {
  return (
    <Icon size={18}>
      <path d="M8 5v14M16 5v14" />
    </Icon>
  )
}

/** An arrowhead pointing on, or back. */
export function NextIcon({ back = false }: { back?: boolean }) {
  return (
    <Icon size={18}>
      <path d={back ? 'm14 6-6 6 6 6' : 'm10 6 6 6-6 6'} strokeLinejoin="round" />
    </Icon>
  )
}
