import { useEffect, useState } from 'react'
import { WORLDS_RELEASED } from '../features'
import { share } from '../lib/share'
import { useDismiss } from '../lib/useDismiss'
import { useMenuOrigin } from '../lib/menuOrigin'
import { useLastDefined } from '../lib/useLastDefined'
import { usePresence } from '../lib/usePresence'
import { useAppStore } from '../state/store'
import { targetFromHash, writeUrlState } from '../state/url'
import { formatYear } from '../time/time'
import { DESTINATIONS, destinationTarget } from '../explore/destinations'
import { surprise } from '../explore/random'
import { useWorldStore } from '../worlds/store'
import {
  addBookmark,
  loadBookmarks,
  removeBookmark,
  saveBookmarks,
  shareUrl,
  type Bookmark,
} from '../explore/bookmarks'
import { CloseIcon, CompassIcon } from './icons'

export function ExploreMenu() {
  const [open, setOpen] = useState(false)
  const menu = useDismiss<HTMLDivElement>(open, setOpen)
  useMenuOrigin(menu, open)
  const {
    ref: listRef,
    present: listPresent,
    closing: listClosing,
  } = usePresence<HTMLDivElement>(open)
  const [busy, setBusy] = useState(false)
  const [surpriseFailed, setSurpriseFailed] = useState(false)
  const [banner, setBanner] = useState<string | null>(null)
  const bannerText = useLastDefined(banner ?? undefined)
  const {
    ref: noticeRef,
    present: noticePresent,
    closing: noticeClosing,
  } = usePresence<HTMLDivElement>(banner !== null)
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
    if (!saveBookmarks(list))
      setNote("This browser won't keep saved views. A private window may be the reason.")
  }

  async function onSurprise() {
    setBusy(true)
    setSurpriseFailed(false)
    try {
      const { target, title } = await surprise()
      goTo(target)
      setBanner(title)
      setOpen(false)
    } catch (e) {
      console.warn('PhiloTerra: no random event', e)
      setSurpriseFailed(true)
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
    goTo(targetFromHash(b.hash, useAppStore.getState().view))
    setOpen(false)
  }

  return (
    <>
      <div className="explore-menu panel" ref={menu}>
        <button className="menu-button" aria-expanded={open} onClick={() => setOpen(!open)}>
          <CompassIcon />
          <span className="menu-label">Explore</span>
        </button>
        {listPresent && (
          <div
            className="menu-list explore-list"
            ref={listRef}
            data-closing={listClosing || undefined}
            inert={listClosing}
          >
            {/* While it looks, the button narrows into a progress bar (index.css). */}
            <button
              className="primary surprise"
              onClick={onSurprise}
              disabled={busy}
              aria-busy={busy}
            >
              <span className="surprise-label">{busy ? 'Finding somewhere…' : 'Surprise me'}</span>
            </button>
            {surpriseFailed && (
              <p className="muted small" role="alert">
                Couldn't load a random event. Check your connection and try again.
              </p>
            )}
            {WORLDS_RELEASED && (
              <button
                className="menu-item"
                onClick={() => {
                  useWorldStore.getState().openFromExplore()
                  setOpen(false)
                }}
              >
                <span>Invent a planet</span>
                <span className="muted small">
                  Make up a planet and watch its moving plates shape the land and sea.
                </span>
              </button>
            )}

            <h3>Saved views</h3>
            <button onClick={saveCurrent}>Save this view</button>
            {note && <p className="muted small">{note}</p>}
            {bookmarks.length === 0 ? (
              <p className="muted small">
                Keeps this place and moment on this device, with the layers you have on.
              </p>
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
                      className="icon-button"
                      aria-label={`Delete ${b.name}`}
                      onClick={() => update(removeBookmark(bookmarks, b.id))}
                    >
                      <CloseIcon />
                    </button>
                  </li>
                ))}
              </ul>
            )}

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
          </div>
        )}
      </div>
      {noticePresent && (
        <div
          className="map-status panel"
          role="status"
          ref={noticeRef}
          data-closing={noticeClosing || undefined}
        >
          {bannerText}
        </div>
      )}
    </>
  )
}
