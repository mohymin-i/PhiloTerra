import { createElement, lazy, type ComponentType } from 'react'

/**
 * Lazily loads a named component export, so each layer's code (and heavy
 * libraries such as astronomy-engine or satellite.js) downloads only when
 * the layer is first shown. Render it inside <Suspense>, under an error
 * boundary: React.lazy keeps a failed download for good, so after a failure
 * the next render starts a fresh one, and the boundary's Try again works.
 */
export function lazyNamed<P extends object, K extends string>(
  load: () => Promise<Record<K, ComponentType<P>>>,
  name: K,
): ComponentType<P> {
  const make = () =>
    lazy(() =>
      load().then(
        (m) => ({ default: m[name] as ComponentType<P> }),
        (error: unknown) => {
          current = make()
          throw error
        },
      ),
    )
  let current = make()
  function Lazy(props: P) {
    return createElement(current, props)
  }
  Lazy.displayName = `Lazy(${name})`
  return Lazy
}
