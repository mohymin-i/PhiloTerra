import { Suspense } from 'react'
import { createPortal } from 'react-dom'
import { ErrorBoundary } from '../../components/ErrorBoundary'
import { WORLDS_RELEASED } from '../../features'
import { lazyNamed } from '../../layers/lazy'
import { useWorldStore } from '../store'

/** The world view (MapLibre, the worker client) loads only when a world opens. */
const WorldView = lazyNamed(() => import('./WorldView'), 'WorldView')

/** Shows the invented-world view over the app while one is open. */
export function WorldsHost() {
  const open = useWorldStore((s) => s.world.status !== 'closed')
  if (!WORLDS_RELEASED || !open) return null
  return createPortal(
    <ErrorBoundary
      fallback={(reset) => (
        <div className="world-view">
          <div className="world-message panel" role="alert">
            <p>The world view couldn't be shown.</p>
            <button onClick={reset}>Try again</button>{' '}
            <button onClick={() => useWorldStore.getState().close()}>Back to Earth</button>
          </div>
        </div>
      )}
    >
      <Suspense
        fallback={
          <div className="world-view">
            <p className="world-message panel" role="status">
              Loading…
            </p>
          </div>
        }
      >
        <WorldView />
      </Suspense>
    </ErrorBoundary>,
    document.body,
  )
}
