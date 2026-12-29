import { useState } from 'react'
import { WORLDS_RELEASED } from '../features'
import { share } from '../lib/share'
import { useDismiss } from '../lib/useDismiss'
import { useMenuOrigin } from '../lib/menuOrigin'
import { usePresence } from '../lib/usePresence'
import { useAppStore } from '../state/store'
import { targetFromHash, writeUrlState } from '../state/url'
import { formatYear } from '../time/time'
import { destinationTarget, HIGHLIGHTS } from '../explore/destinations'
import { useBanner } from '../explore/banner'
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
import { StatusSlot } from './ui'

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
  const showBanner = useBanner((s) => s.show)
  const [bookmarks, setBookmarks] = useState<Bookmark[]>(loadBookmarks)
  const [note, setNote] = useState('')
  const goTo = useAppStore((s) => s.goTo)

  /** Closes the menu once something in it was picked, with the focus back on its button. */
  function close() {
    menu.current?.querySelector<HTMLElement>(':scope > button')?.focus()
    setOpen(false)
  }

  /** Shows and stores the list, saying `done` or that this browser wouldn't store it. */
  function update(list: Bookmark[], done = '') {
    setBookmarks(list)
    setNote(
      saveBookmarks(list)
        ? done
        : "This browser won't keep saved views. A private window may be the reason.",
    )
  }

  async function onSurprise() {
    setBusy(true)
    setSurpriseFailed(false)
    try {
      const { target, title, blurb } = await surprise()
      goTo(target)
      showBanner({ title, blurb })
      close()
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
    update(addBookmark(bookmarks, name, writeUrlState(s)), 'Saved on this device.')
  }

  function openBookmark(b: Bookmark) {
    goTo(targetFromHash(b.hash, useAppStore.getState().view))
    close()
  }

  return (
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

          <h2>Saved views</h2>
          <button onClick={saveCurrent}>Save this view</button>
          <StatusSlot>{note && <p className="muted small">{note}</p>}</StatusSlot>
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

          <h2>Highlights</h2>
          <div>
            {HIGHLIGHTS.map(({ name, destinations }, i) => (
              <details key={name} className="highlight-group" open={i === 0}>
                <summary>
                  {name} <span className="muted small">{destinations.length}</span>
                </summary>
                <ul>
                  {destinations.map((d) => (
                    <li key={d.id}>
                      <button
                        className="menu-item"
                        onClick={() => {
                          goTo(destinationTarget(d))
                          showBanner({ title: d.title })
                          close()
                        }}
                      >
                        <span>{d.title}</span>
                        <span className="muted small">{d.blurb}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </details>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
