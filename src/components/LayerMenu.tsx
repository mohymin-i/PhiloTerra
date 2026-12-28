import { useState } from 'react'
import { useDismiss } from '../lib/useDismiss'
import { useMenuOrigin } from '../lib/menuOrigin'
import { usePresence } from '../lib/usePresence'
import { LAYERS } from '../layers/registry'
import { layerSupports, type LayerCategory } from '../layers/types'
import { useAppStore } from '../state/store'
import { LayersIcon } from './icons'
import { Switch } from './ui'

/** The groups folded open at first; the others show what is on in them. */
const OPEN: LayerCategory[] = ['Place', 'History']

export function LayerMenu() {
  const [open, setOpen] = useState(false)
  // Kept while the page is open, so the menu comes back as it was left.
  const [unfolded, setUnfolded] = useState(OPEN)
  const menu = useDismiss<HTMLDivElement>(open, setOpen)
  useMenuOrigin(menu, open)
  const {
    ref: listRef,
    present: listPresent,
    closing: listClosing,
  } = usePresence<HTMLDivElement>(open)
  const active = useAppStore((s) => s.activeLayers)
  const year = useAppStore((s) => s.year)
  const toggleLayer = useAppStore((s) => s.toggleLayer)

  // Only layers in the menu: links and defaults may name shelved or removed ones.
  const shown = LAYERS.filter((l) => active.includes(l.id)).length
  const groups = new Map<LayerCategory, typeof LAYERS>()
  for (const l of LAYERS) groups.set(l.category, [...(groups.get(l.category) ?? []), l])

  return (
    <div className="layer-menu panel" ref={menu}>
      <button className="menu-button" aria-expanded={open} onClick={() => setOpen(!open)}>
        <LayersIcon />
        <span className="menu-label">Layers</span>
        {shown > 0 && (
          // Keyed by the number, so a new one pops in.
          <span className="count" key={shown}>
            <span className="sr-only">, </span>
            {shown}
            <span className="sr-only"> on</span>
          </span>
        )}
      </button>
      {listPresent && (
        <div
          className="layer-list"
          ref={listRef}
          data-closing={listClosing || undefined}
          inert={listClosing}
        >
          {[...groups].map(([category, layers]) => {
            const on = layers.filter((l) => active.includes(l.id)).length
            return (
              <details
                key={category}
                className="layer-group"
                open={unfolded.includes(category)}
                onToggle={(e) => {
                  const now = e.currentTarget.open
                  setUnfolded((was) => [
                    ...was.filter((c) => c !== category),
                    ...(now ? [category] : []),
                  ])
                }}
              >
                <summary>
                  {category}{' '}
                  <span className="muted small">
                    {on} of {layers.length} on
                  </span>
                </summary>
                {layers.map((l) => {
                  const available = layerSupports(l, year)
                  return (
                    <label key={l.id} className={available ? '' : 'unavailable'}>
                      <Switch checked={active.includes(l.id)} onChange={() => toggleLayer(l.id)} />
                      <span className="layer-text">
                        <span className="layer-name">
                          {l.name}
                          {!available && <span className="muted small">Not at this time</span>}
                        </span>
                        <span className="muted small">{l.description}</span>
                      </span>
                    </label>
                  )
                })}
              </details>
            )
          })}
        </div>
      )}
    </div>
  )
}
