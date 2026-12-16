import { useLibrary } from '../account/library'
import { useAccountStore } from '../account/store'
import { ListingStatus, SignInPrompt, ViewLink } from './AccountParts'
import { ExternalLink } from './ui'
import { CloseIcon } from './icons'

/** The account dialog's Saved articles tab: what was saved, newest first. */
export function SavedArticlesTab() {
  const signedIn = useAccountStore((s) => s.status.kind === 'signed-in')
  const articles = useLibrary((s) => s.articles)
  const removeArticle = useLibrary((s) => s.removeArticle)

  if (!signedIn)
    return (
      <SignInPrompt>
        Keep the Wikipedia articles you come across, to read later on any device you sign in on.
      </SignInPrompt>
    )
  if (articles.kind !== 'ready') return <ListingStatus listing={articles} what="saved articles" />
  if (articles.items.length === 0)
    return (
      <p className="muted">
        Nothing saved yet. Press the bookmark beside an article in a place's panel to keep it here,
        with the place and moment you found it at.
      </p>
    )

  const items = [...articles.items].sort((a, b) => b.savedAt - a.savedAt)
  return (
    <ul className="item-list saved-list">
      {items.map((a) => (
        <li key={a.id} className="item">
          {a.thumbnail && <img className="item-thumb" src={a.thumbnail} alt="" loading="lazy" />}
          <div className="item-text">
            <ExternalLink href={a.url}>{a.title}</ExternalLink>
            {a.description && <div className="muted small">{a.description}</div>}
            <div className="muted small">
              Saved at <ViewLink view={a.view} />
            </div>
          </div>
          <button
            className="icon-button"
            aria-label={`Remove ${a.title}`}
            title="Remove"
            onClick={() => removeArticle(a.id)}
          >
            <CloseIcon />
          </button>
        </li>
      ))}
    </ul>
  )
}
