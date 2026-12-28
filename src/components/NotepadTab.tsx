import { memo, useCallback, useEffect, useRef, useState } from 'react'
import { accountErrorDetail } from '../account/errors'
import { SessionEnded, useLibrary, viewLabel, viewNow } from '../account/library'
import { LIMITS } from '../account/records'
import type { Note } from '../account/service'
import { canKeep, useAccountStore } from '../account/store'
import { ListingStatus, SignInPrompt, ViewLink } from './AccountParts'
import { HoldButton } from './HoldButton'

/** How long typing pauses before a note is stored. */
const SAVE_AFTER_MS = 800

/** The account dialog's Notepad tab: notes, each kept with where and when it was begun. */
export function NotepadTab() {
  const allowed = useAccountStore(canKeep)
  const notes = useLibrary((s) => s.notes)
  const addNote = useLibrary((s) => s.addNote)
  // The note just made, to type in at once.
  const [fresh, setFresh] = useState<string | null>(null)

  // New notes left empty last time are dropped, as they were never stored.
  useEffect(() => useLibrary.getState().discardEmptyNotes(), [])

  if (!allowed)
    return (
      <SignInPrompt>
        Jot down notes as you explore. Each keeps the place and moment it was begun at, and is there
        on any device you sign in on.
      </SignInPrompt>
    )
  if (notes.kind !== 'ready') return <ListingStatus listing={notes} what="notes" />

  const items = [...notes.items].sort((a, b) => b.createdAt - a.createdAt)
  return (
    <>
      <button className="account-button" onClick={() => setFresh(addNote(viewNow()).id)}>
        New note
      </button>
      {items.length === 0 ? (
        <p className="muted">
          No notes yet. A new note keeps the place and moment on the map, so you can go back there
          from it.
        </p>
      ) : (
        <ul className="note-list">
          {items.map((n) => (
            <NoteCard key={n.id} note={n} focus={n.id === fresh} />
          ))}
        </ul>
      )}
    </>
  )
}

type SaveState = 'idle' | 'saving' | 'saved' | { failed: unknown }

/**
 * One note. Its text is stored once typing pauses, when it loses the focus,
 * when the page is hidden and when it closes; a failure says so, with Try
 * again, and the text stays until it is stored.
 */
const NoteCard = memo(function NoteCard({ note, focus }: { note: Note; focus: boolean }) {
  const { id } = note
  const [text, setText] = useState(note.text)
  const [save, setSave] = useState<SaveState>('idle')
  const [confirming, setConfirming] = useState(false)
  /** Text typed but not yet sent to be stored. */
  const unsaved = useRef<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const mounted = useRef(false)
  const area = useRef<HTMLTextAreaElement>(null)

  const flush = useCallback(() => {
    clearTimeout(timer.current)
    const value = unsaved.current
    if (value === null) return
    unsaved.current = null
    if (mounted.current) setSave('saving')
    useLibrary
      .getState()
      .writeNote(id, value)
      .then(
        () => {
          if (mounted.current && unsaved.current === null) setSave('saved')
        },
        (error: unknown) => {
          // Not for whoever is signed in now to see, nor to store.
          if (error instanceof SessionEnded) return
          // Kept to send again, unless newer text is waiting.
          unsaved.current ??= value
          if (mounted.current) {
            console.warn("PhiloTerra: couldn't store a note", error)
            setSave({ failed: error })
          } else {
            unsaved.current = null
            reportUnsaved(id, value, error)
          }
        },
      )
  }, [id])

  useEffect(() => {
    mounted.current = true
    const onHide = () => {
      if (document.visibilityState === 'hidden') flush()
    }
    document.addEventListener('visibilitychange', onHide)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      mounted.current = false
      flush()
    }
  }, [flush])

  useEffect(() => {
    if (focus) area.current?.focus()
  }, [focus])

  function remove() {
    clearTimeout(timer.current)
    unsaved.current = null
    useLibrary.getState().deleteNote(id)
  }

  const where = viewLabel(note.view)
  return (
    <li className="note">
      <textarea
        ref={area}
        aria-label={`Note at ${where}`}
        placeholder="Write a note…"
        value={text}
        maxLength={LIMITS.note}
        rows={3}
        onChange={(e) => {
          setText(e.target.value)
          unsaved.current = e.target.value
          setSave('saving')
          clearTimeout(timer.current)
          timer.current = setTimeout(flush, SAVE_AFTER_MS)
        }}
        onBlur={flush}
      />
      <div className="note-footer small">
        <span className="muted">
          At <ViewLink view={note.view} />
        </span>
        <SaveStatus save={save} onRetry={flush} />
        {confirming ? (
          <span className="note-confirm">
            Delete this note?{' '}
            <button className="danger" onClick={remove}>
              Delete
            </button>
            <button onClick={() => setConfirming(false)}>Cancel</button>
          </span>
        ) : text === '' ? (
          // An empty note goes without asking.
          <button
            className="note-delete"
            aria-label={`Delete the note at ${where}`}
            onClick={remove}
          >
            Delete
          </button>
        ) : (
          // One with something in it goes when Delete is held; a screen reader's click asks.
          <HoldButton
            className="note-delete"
            aria-label={`Delete the note at ${where}`}
            action="delete the note"
            onConfirm={remove}
            onClickInstead={() => setConfirming(true)}
          >
            Delete
          </HoldButton>
        )}
      </div>
    </li>
  )
})

function SaveStatus({ save, onRetry }: { save: SaveState; onRetry: () => void }) {
  if (save === 'idle') return null
  if (save === 'saving') return <span className="muted">Saving…</span>
  if (save === 'saved') return <span className="muted">Saved</span>
  return (
    <span className="note-problem" role="alert">
      Not saved. {accountErrorDetail(save.failed)}{' '}
      <button className="link-button" onClick={onRetry}>
        Try again
      </button>
    </span>
  )
}

/** A note's text that couldn't be stored after its card closed, said above the map. */
function reportUnsaved(id: string, text: string, error: unknown) {
  console.warn("PhiloTerra: couldn't store a note", error)
  const library = useLibrary.getState()
  library.report({
    message: `A note's latest changes weren't saved. ${accountErrorDetail(error)}`.trim(),
    retry: () => {
      useLibrary
        .getState()
        .writeNote(id, text)
        .catch((e: unknown) => {
          if (!(e instanceof SessionEnded)) reportUnsaved(id, text, e)
        })
    },
  })
}
