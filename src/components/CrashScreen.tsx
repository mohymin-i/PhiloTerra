/** Last resort if the app itself fails: a way out instead of a blank page. */
export function CrashScreen() {
  return (
    <div className="app-error panel" role="alert">
      <p>Something went wrong.</p>
      <button onClick={() => location.reload()}>Reload</button>{' '}
      <button
        onClick={() => {
          // Drop the view in the link, in case that is what broke.
          history.replaceState(null, '', location.pathname + location.search)
          location.reload()
        }}
      >
        Start over
      </button>
    </div>
  )
}
