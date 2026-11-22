import { lazy, type ComponentType } from 'react'

/**
 * Lazily loads a named component export, so each layer's code (and heavy
 * libraries such as astronomy-engine or satellite.js) downloads only when
 * the layer is first shown. Render it inside <Suspense>.
 */
export function lazyNamed<P extends object, K extends string>(
  load: () => Promise<Record<K, ComponentType<P>>>,
  name: K,
): ComponentType<P> {
  const component = lazy(() => load().then((m) => ({ default: m[name] as ComponentType<P> })))
  // React types lazy components as "exotic"; they render exactly like ComponentType<P>.
  return component as unknown as ComponentType<P>
}
