import { useState } from 'react'
import { useStoryStore } from '../stories/store'
import { STORIES } from '../stories/stories'
import { Dialog } from './Dialog'
import { BookIcon } from './icons'

/** The Stories button in the top bar, and the dialog it opens: a card for each story. */
export function StoriesMenu() {
  const [open, setOpen] = useState(false)
  return (
    <div className="stories-menu panel">
      <button
        className="menu-button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        <BookIcon />
        <span className="menu-label">Stories</span>
      </button>
      <Dialog open={open} title="Stories" onClose={() => setOpen(false)} className="stories-dialog">
        <p className="muted small stories-intro">History told step by step on the globe.</p>
        <ul className="story-grid">
          {STORIES.map((story) => (
            <li key={story.id}>
              {/* Opening a story takes the top bar, and this dialog with it, off the page. */}
              <button onClick={() => useStoryStore.getState().open(story)}>
                <span className="story-date small">{story.dates}</span>
                <span className="story-title">{story.title}</span>
                <span className="muted small">{story.blurb}</span>
              </button>
            </li>
          ))}
        </ul>
      </Dialog>
    </div>
  )
}
