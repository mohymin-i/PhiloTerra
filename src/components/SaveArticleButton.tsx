import { useRef } from 'react'
import { useAccountDialog } from '../account/dialog'
import { useLibrary, viewNow, type ArticleToSave } from '../account/library'
import { canKeep, useAccountStore } from '../account/store'
import { ACCOUNTS_RELEASED } from '../features'
import { BookmarkIcon } from './icons'

/**
 * A bookmark beside an article, saving it to the account's Saved articles
 * with the view on screen, or taking it out again. Signed out, it opens the
 * account dialog to sign in.
 */
export function SaveArticleButton({ article }: { article: ArticleToSave }) {
  return ACCOUNTS_RELEASED ? <SaveButton article={article} /> : null
}

function SaveButton({ article }: { article: ArticleToSave }) {
  /** The button, which gives a little pop as it saves (index.css): only then, not when it shows. */
  const popped = useRef<HTMLButtonElement>(null)
  const allowed = useAccountStore(canKeep)
  const listing = useLibrary((s) => s.articles.kind)
  const saved = useLibrary(
    (s) => s.articles.kind === 'ready' && s.articles.items.some((a) => a.id === article.id),
  )
  // Whether it is saved isn't known until the list has loaded.
  const loading = allowed && listing === 'loading'

  function onClick() {
    const dialog = useAccountDialog.getState()
    // Signed out, or yet to confirm their address: the Account tab says which.
    if (!allowed) return dialog.open('account', 'Sign in or create an account to save articles.')
    const library = useLibrary.getState()
    // The list couldn't load: its tab says why, with Try again.
    if (library.articles.kind !== 'ready') return dialog.open('saved')
    if (saved) library.removeArticle(article.id)
    else {
      library.saveArticle(article, viewNow())
      popped.current?.classList.add('popped')
    }
  }

  return (
    <button
      ref={popped}
      className="icon-button save-button"
      onAnimationEnd={(e) => e.currentTarget.classList.remove('popped')}
      aria-label={`Save ${article.title}`}
      aria-pressed={saved}
      title={
        loading
          ? 'Loading your saved articles…'
          : saved
            ? 'Saved. Press to take it out of your saved articles'
            : 'Save to read later'
      }
      disabled={loading}
      onClick={onClick}
    >
      <BookmarkIcon filled={saved} />
    </button>
  )
}
