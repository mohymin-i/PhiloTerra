import { useEffect, useState } from 'react'
import { useAppStore } from '../state/store'
import { readUrlState, writeUrlState } from '../state/url'
import { formatYear } from '../time/time'
import { DESTINATIONS, destinationTarget } from '../explore/destinations'
import { surprise } from '../explore/random'
import {
  addBookmark,
  loadBookmarks,
  removeBookmark,
  saveBookmarks,
  shareUrl,
  type Bookmark,
} from '../explore/bookmarks'

/** Share via the system sheet on phones, else copy the link. */
async function share(title: string, url: string): Promise<string> {
  try {
    if (navigator.share) {
      await navigator.share({ title, url })
      return ''
    }
    await navigator.clipboard.writeText(url)
    return 'Link copied'
  } catch {
    return url // let the user copy it by hand
  }
}

export function ExploreMenu() {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [banner, setBanner] = useState<string | null>(null)
  const [bookmarks, setBookmarks] = useState<Bookmark[]>(loadBookmarks)
  const [note, setNote] = useState('')
  const goTo = useAppStore((s) => s.goTo)

  useEffect(() => {
    if (!banner) return
    const t = setTimeout(() => setBanner(null), 5000)
    return () => clearTimeout(t)
  }, [banner])

  function update(list: Bookmark[]) {
    setBookmarks(list)
    if (!saveBookmarks(list)) setNote("This browser won't keep saved views (private mode?).")
  }

  async function onSurprise() {
    setBusy(true)
    try {
      const { target, title } = await surprise()
      goTo(target)
      setBanner(title)
      setOpen(false)
    } finally {
      setBusy(false)
    }
  }

  function saveCurrent() {
    const s = useAppStore.getState()
    const name = `${s.place?.name ?? 'View'} · ${formatYear(s.year)}`
    update(addBookmark(bookmarks, name, writeUrlState(s)))
    setNote('Saved on this device.')
  }

  function openBookmark(b: Bookmark) {
    const u = readUrlState(b.hash)
    goTo({
      view: u.view ?? useAppStore.getState().view,
      place: u.place ?? null,
      year: u.year,
      timeMode: u.timeMode,
      activeLayers: u.activeLayers,
    })
    setOpen(false)
  }

  return (
    <>
      <div className="explore-menu panel">
        <button aria-expanded={open} onClick={() => setOpen(!open)}>
          Explore
        </button>
        {open && (
          <div className="menu-list explore-list">
            <button className="primary surprise" onClick={onSurprise} disabled={busy}>
              {busy ? 'Finding somewhere…' : 'Surprise me'}
            </button>

            <h3>Highlights</h3>
            <ul>
              {DESTINATIONS.map((d) => (
                <li key={d.id}>
                  <button
                    className="menu-item"
                    onClick={() => {
                      goTo(destinationTarget(d))
                      setBanner(d.title)
                      setOpen(false)
                    }}
                  >
                    <span>{d.title}</span>
                    <span className="muted small">{d.blurb}</span>
                  </button>
                </li>
              ))}
            </ul>

            <h3>Saved views</h3>
            <button onClick={saveCurrent}>Save this view</button>
            {note && <p className="muted small">{note}</p>}
            {bookmarks.length === 0 ? (
              <p className="muted small">Nothing saved yet.</p>
            ) : (
              <ul>
                {bookmarks.map((b) => (
                  <li key={b.id} className="bookmark">
                    <button className="menu-item" onClick={() => openBookmark(b)}>
                      {b.name}
                    </button>
                    <button
                      aria-label={`Share ${b.name}`}
                      onClick={async () => setNote(await share(b.name, shareUrl(b.hash)))}
                    >
                      Share
                    </button>
                    <button
                      aria-label={`Delete ${b.name}`}
                      onClick={() => update(removeBookmark(bookmarks, b.id))}
                    >
                      ×
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
      {banner && (
        <div className="map-status panel" role="status">
          {banner}
        </div>
      )}
    </>
  )
}
