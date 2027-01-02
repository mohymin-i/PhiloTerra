import { useState } from 'react'
import { useMenuOrigin } from '../lib/menuOrigin'
import { useDismiss } from '../lib/useDismiss'
import { usePresence } from '../lib/usePresence'
import { useStoryStore } from '../stories/store'
import { STORIES } from '../stories/stories'
import { BookIcon } from './icons'

export function StoriesMenu() {
  const [open, setOpen] = useState(false)
  const menu = useDismiss<HTMLDivElement>(open, setOpen)
  useMenuOrigin(menu, open)
  const { ref, present, closing } = usePresence<HTMLDivElement>(open)
  return (
    <div className="stories-menu panel" ref={menu}>
      <button className="menu-button" aria-expanded={open} onClick={() => setOpen(!open)}>
        <BookIcon />
        <span className="menu-label">Stories</span>
      </button>
      {present && (
        <div
          className="menu-list explore-list"
          ref={ref}
          data-closing={closing || undefined}
          inert={closing}
        >
          <p className="muted small">History told step by step on the globe.</p>
          <ul>
            {STORIES.map((story) => (
              <li key={story.id}>
                <button className="menu-item" onClick={() => useStoryStore.getState().open(story)}>
                  <span>{story.title}</span>
                  <span className="muted small">{story.blurb}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
